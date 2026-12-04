"use client";

import Link from "next/link";
import { ExternalLink, MapPinned, Route } from "lucide-react";
import { useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Alert, Button, buttonStyles, Field, Input } from "@warren/ui";
import type { RouteVisit } from "@/lib/route-visits";
import { centralToday, zone } from "@/lib/scheduling";
import { planRoute, zoomRouteMap } from "./actions";
import type { RouteMapData } from "@/lib/google-routing";
import { fitRoute, shiftViewport, MAP_WIDTH, MAP_HEIGHT, type MapViewport } from "@/lib/route-viewport";

const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone });
const time = (value: string) => clock.format(new Date(value));

// Google Maps directions links accept at most 9 stops between start and finish,
// so longer routes are split into consecutive parts that share their end points.
const MAX_WAYPOINTS = 9;
type LinkStop = { marker: string; address: string; approximate: boolean };

function googleMapsLinks(data: RouteMapData, stops: LinkStop[]) {
  const coordinate = ({ lat, lng }: RouteMapData["origin"]) => `${lat.toFixed(6)},${lng.toFixed(6)}`;
  // An approximate pin may sit on the wrong road, so navigate approximate stops by their written address.
  const points = [
    coordinate(data.origin),
    ...data.ordered.map((point, index) => stops[index]?.approximate && stops[index].address ? stops[index].address : coordinate(point)),
    coordinate(data.destination),
  ];
  const links: { url: string; first: number; last: number }[] = [];
  for (let start = 0; start < points.length - 1; start += MAX_WAYPOINTS + 1) {
    const end = Math.min(start + MAX_WAYPOINTS + 1, points.length - 1);
    const url = new URL("https://www.google.com/maps/dir/");
    url.searchParams.set("api", "1");
    url.searchParams.set("origin", points[start]);
    url.searchParams.set("destination", points[end]);
    const waypoints = points.slice(start + 1, end);
    if (waypoints.length) url.searchParams.set("waypoints", waypoints.join("|"));
    url.searchParams.set("travelmode", "driving");
    links.push({ url: url.toString(), first: start, last: end });
  }
  return links;
}

function GoogleMapsLinks({ data, stops }: { data: RouteMapData; stops: LinkStop[] }) {
  const links = googleMapsLinks(data, stops);
  const markers = stops.map(stop => stop.marker);
  // Point 0 is the start (S) and the final point is the finish; everything between is a routed stop.
  const label = (index: number) => index === 0 ? "start" : index === markers.length + 1 ? "finish" : `stop ${markers[index - 1]}`;
  return <div className="flex flex-wrap gap-2">
    {links.map((link, part) => <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className={buttonStyles({ variant: "secondary", size: "sm" })}>
      <ExternalLink size={16} aria-hidden="true" />
      {links.length === 1 ? "Open in Google Maps" : `Google Maps part ${part + 1}: ${label(link.first)} to ${label(link.last)}`}
      <span className="sr-only">(opens in a new tab)</span>
    </a>)}
  </div>;
}

function VisitLink({ visit }: { visit: RouteVisit }) {
  if (!visit.jobId) return <strong>{visit.title}</strong>;
  return <Link href={`/schedule/jobs/${visit.jobId}`} className="font-semibold underline underline-offset-4">
    #{visit.number} {visit.title}
  </Link>;
}

function RouteMap({ image, data }: { image: string; data: RouteMapData }) {
  const [initial] = useState(() => fitRoute(data));
  const [detail, setDetail] = useState<{ image: string; view: MapViewport }>();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const busy = useRef(false);
  const view = detail?.view ?? initial;

  const move = useCallback((target: MapViewport) => {
    if (busy.current) return;
    busy.current = true;
    setError(false);
    startTransition(async () => {
      try {
        const result = await zoomRouteMap(data, target.center, target.zoom);
        if (result) setDetail({ image: result, view: target });
        else setError(true);
      } catch {
        setError(true);
      } finally {
        busy.current = false;
      }
    });
  }, [data]);

  const zoom = useCallback((step: number, x = 0, y = 0) => {
    const level = Math.max(0, Math.min(19, view.zoom + step));
    if (level !== view.zoom) move(shiftViewport(view, level, x, y));
  }, [move, view]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    function onWheel(event: WheelEvent) {
      if (event.ctrlKey || !event.deltaY || !element) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      zoom(Math.sign(-event.deltaY),
        ((event.clientX - rect.left) / rect.width - 0.5) * MAP_WIDTH,
        ((event.clientY - rect.top) / rect.height - 0.5) * MAP_HEIGHT);
    }
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [zoom]);

  return <div>
    <fieldset disabled={pending} className="flex flex-wrap items-center gap-2 border-b border-line/15 p-3 text-sm">
      <Button variant="secondary" size="sm" aria-label="Zoom out" disabled={view.zoom === 0} onClick={() => zoom(-1)}>−</Button>
      <Button variant="secondary" size="sm" aria-label="Zoom in" disabled={view.zoom === 19} onClick={() => zoom(1)}>+</Button>
      <Button variant="secondary" size="sm" disabled={!detail} onClick={() => { setDetail(undefined); setError(false); }}>Fit route</Button>
      <span className="text-muted">Scroll to zoom. Drag to pan.</span>
    </fieldset>
    <div ref={viewport} role="region" aria-label="Route map. Use the arrow keys to pan." tabIndex={0}
      className="touch-none select-none cursor-grab active:cursor-grabbing"
      onKeyDown={event => {
        const offsets: Record<string, [number, number]> = {
          ArrowLeft: [100, 0], ArrowRight: [-100, 0], ArrowUp: [0, 100], ArrowDown: [0, -100],
        };
        const offset = offsets[event.key];
        if (!offset) return;
        event.preventDefault();
        move(shiftViewport(view, view.zoom, ...offset, true));
      }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0 || busy.current) return;
        drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerCancel={() => { drag.current = null; }}
      onPointerUp={event => {
        const start = drag.current;
        if (!start || start.id !== event.pointerId) return;
        drag.current = null;
        const dx = event.clientX - start.x, dy = event.clientY - start.y;
        if (Math.hypot(dx, dy) < 5) return;
        const rect = event.currentTarget.getBoundingClientRect();
        move(shiftViewport(view, view.zoom, dx * MAP_WIDTH / rect.width, dy * MAP_HEIGHT / rect.height, true));
      }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Private, transient provider image. */}
      <img src={detail?.image ?? image} alt="Road route with labeled visit markers" width={1280} height={840}
        draggable={false} className="h-auto w-full" />
    </div>
    {pending && <p role="status" className="px-3 py-1 text-sm">Loading map detail…</p>}
    {error && <p role="alert" className="px-3 py-1 text-sm">Map detail was unavailable. Try again.</p>}
  </div>;
}

export function Planner({ day, lead, visits, configured, depot }: {
  day: string; lead: string; visits: RouteVisit[]; configured: boolean; depot: string;
}) {
  const [state, action, pending] = useActionState(planRoute, {});
  const [dirty, setDirty] = useState(false);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const plan = dirty || pending ? undefined : state.plan;

  function useLocation() {
    setLocationError("");
    if (!navigator.geolocation) {
      setLocationError("Location is unavailable in this browser. Enter the truck’s current address instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setGps({ lat: coords.latitude, lng: coords.longitude });
        setDirty(true);
        setLocating(false);
      },
      () => {
        setLocationError("Couldn’t get your location. Check browser location permissions or enter the truck’s address.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  return <div className="mt-4 grid gap-5 xl:grid-cols-[minmax(300px,0.85fr)_minmax(0,1.4fr)]">
    <div className="grid content-start gap-5">
      <form action={action} onReset={event => event.preventDefault()} onChange={() => setDirty(true)}
        onSubmit={() => setDirty(false)} className="portal-panel p-5">
        <input type="hidden" name="day" value={day} />
        <input type="hidden" name="lead" value={lead} />
        {gps && <>
          <input type="hidden" name="gps" value="on" />
          <input type="hidden" name="latitude" value={gps.lat} />
          <input type="hidden" name="longitude" value={gps.lng} />
        </>}
        <h3 className="font-semibold">Route setup</h3>
        <fieldset disabled={pending} className="mt-4 grid gap-3">
          {day === centralToday() && <div className="space-y-2">
            <Button variant="secondary" size="sm" onClick={useLocation} disabled={locating}>
              {locating ? "Finding location…" : gps ? "Refresh my location" : "Use my location"}
            </Button>
            {gps && <p className="text-sm" role="status">Starting from your location now.{" "}
              <Button variant="link" onClick={() => { setGps(null); setDirty(true); }}>Use an address</Button>
            </p>}
            {locationError && <p role="alert" className="text-sm text-danger">{locationError}</p>}
          </div>}
          {!gps && <Field label="Start address">
            <Input name="origin" defaultValue={depot} required maxLength={500} placeholder="Street, city, state ZIP" />
          </Field>}
          <Field label="End address">
            <Input name="destination" maxLength={500}
              required={Boolean(gps && !depot)} placeholder={gps ? "Returns to the shop if blank" : "Returns to start if blank"} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {!gps && <Field label="Earliest start">
              <Input type="time" name="departure" required defaultValue="07:00" />
            </Field>}
            <Field label="Latest finish">
              <Input type="time" name="finish" required defaultValue="18:00" />
            </Field>
          </div>
          {!gps && <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="flexible" className="mt-1" />
            <span><span className="font-semibold">Preview flexible visit times</span><br />
              <span className="text-muted">Find a proposed order within route hours. Confirm any new times with customers before updating bookings.</span>
            </span>
          </label>}
          <details className="rounded-md border border-line/20 p-3">
            <summary className="cursor-pointer text-sm font-semibold">Add an urgent call to the preview</summary>
            <div className="mt-3 grid gap-3">
              <Field label="Urgent call address">
                <Input name="urgentAddress" maxLength={500} />
              </Field>
              <Field label="Latest arrival (Central Time)">
                <Input type="time" name="urgentDeadline" />
              </Field>
              <Field label="Minutes on site">
                <Input type="number" name="urgentMinutes" min={5} max={480} defaultValue={30} />
              </Field>
            </div>
          </details>
        </fieldset>
        <Button type="submit" className="mt-4" disabled={!configured || pending || locating}>
          <Route size={17} aria-hidden="true" /> {pending ? "Calculating route…" : gps ? "Recalculate remaining stops" : "Calculate route"}
        </Button>
        {!configured && <p className="mt-3 text-sm text-muted">Route maps need to be connected by your portal administrator.</p>}
        {!dirty && state.error && <Alert tone="error" className="mt-3">{state.error}</Alert>}
      </form>
      <section className="portal-panel p-5">
        <h3 className="font-semibold">Scheduled visits</h3>
        {!visits.length && <p className="mt-2 text-sm text-muted">No scheduled field visits for this crew and day.</p>}
        <ul className="mt-2 divide-y divide-line/15 text-sm">
          {visits.map(visit => <li key={visit.id} className="py-3">
            <VisitLink visit={visit} />
            <p className="mt-1 text-muted">{time(visit.start)} – {time(visit.end)} · {visit.address || "Address needed"}</p>
          </li>)}
        </ul>
      </section>
    </div>
    <section className="portal-panel self-start overflow-hidden">
      <div className="border-b border-line/15 p-5">
        <h3 className="flex items-center gap-2 font-semibold"><MapPinned size={19} aria-hidden="true" /> Route map</h3>
        {plan && <p className="mt-1 text-sm text-muted" role="status">
          {plan.stops.length} routed · {plan.miles.toFixed(1)} mi · {plan.driveMinutes} min estimated driving
        </p>}
      </div>
      {plan ? <>
        {plan.map
          ? <RouteMap key={plan.map} image={plan.map} data={plan.mapData} />
          : <p className="p-5 text-sm text-danger">The map image was unavailable. Review the route details below.</p>}
        <div className="space-y-4 p-5 text-sm">
          {plan.stops.length > 0 && <GoogleMapsLinks data={plan.mapData} stops={plan.stops} />}
          {plan.map && <p className="text-muted">S is the start. Z marks a separate finish. Gray pins are visits that need attention.</p>}
          {plan.flexible && <Alert tone="notice">Proposed visit times. The schedule still shows the original appointments.</Alert>}
          {!plan.flexible && plan.stops.some(stop => Math.abs(Date.parse(stop.visitStart) - Date.parse(stop.start)) >= 5 * 60000) &&
            <Alert tone="notice">Some arrivals shift from the booked time (up to 30 minutes) to fit drive times. Let those customers know.</Alert>}
          {plan.trafficWarning && <Alert tone="notice">Traffic estimates are incomplete or may cause delays. Check the time between stops before dispatch.</Alert>}
          {plan.departure && plan.stops.length > 0 && <p><strong>Depart</strong> {time(plan.departure)}</p>}
          <ol className="space-y-3">
            {plan.stops.map(stop => <li key={stop.id} className="flex items-start gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-route font-semibold text-white">{stop.marker}</span>
              <div><VisitLink visit={stop} /><p className="text-muted">{time(stop.visitStart)} · {stop.address}</p>
                {stop.approximate && <p className="text-danger">Approximate map location: Google matched only the road or area. Confirm the address before dispatch.</p>}</div>
            </li>)}
          </ol>
          {plan.finish && plan.stops.length > 0 && <p><strong>Finish</strong> {time(plan.finish)}</p>}
          {plan.omitted.length > 0 && <section className="rounded-md border border-accent/30 p-4">
            <h4 className="font-semibold">{plan.omitted.length} {plan.omitted.length === 1 ? "visit needs" : "visits need"} attention</h4>
            <ul className="mt-2 space-y-2">{plan.omitted.map(({ visit, reason }) => <li key={visit.id}>
              <VisitLink visit={visit} /><p className="text-muted">{reason}</p>
            </li>)}</ul>
          </section>}
        </div>
      </> : <div className="grid min-h-64 place-items-center bg-sand p-8 text-center text-sm text-muted" role="status">
        {pending ? "Finding the route and checking visit times…" : "Calculate the route to see the stops, drive order, and estimated travel time."}
      </div>}
    </section>
  </div>;
}
