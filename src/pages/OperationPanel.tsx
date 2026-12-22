import { ArrowRight, FileText, Hotel, Truck, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { useOperationName } from "@/hooks/useOperationName";

const workAreas = [
  {
    title: "Transport desk",
    description: "Allocate vehicles and check availability.",
    icon: Truck,
    links: [
      { label: "Transport Allocation", path: "/transport-allocation" },
      { label: "Vehicle Availability Chart", path: "/vehicle-availability" },
    ],
  },
  {
    title: "Hotels",
    description: "Review hotel records across your sources.",
    icon: Hotel,
    links: [
      { label: "Hotels", path: "/hotels" },
      { label: "VSR Master Hotels", path: "/hotels/tbo-master" },
      { label: "AxisRooms Hotels", path: "/hotels/axisrooms" },
    ],
  },
  {
    title: "Vendors & drivers",
    description: "Manage the people behind each trip.",
    icon: Users,
    links: [
      { label: "Vendor", path: "/vendor" },
      { label: "Driver", path: "/driver" },
    ],
  },
  {
    title: "Planning & places",
    description: "Create itineraries and manage destinations.",
    icon: FileText,
    links: [
      { label: "Create Itinerary", path: "/create-itinerary" },
      { label: "Hotspot", path: "/hotspots" },
      { label: "Activity", path: "/activities" },
      { label: "Locations", path: "/locations" },
      { label: "Vehicle Type", path: "/settings/vehicle-type" },
    ],
  },
] as const;

export default function OperationPanel() {
  const name = useOperationName();

  return (
    <div className="min-h-[calc(100vh-10rem)] space-y-6 bg-[#f8f8fa] py-7">
      <section className="overflow-hidden rounded-2xl bg-gradient-to-r from-[#47218c] via-[#7040ad] to-[#d942a0] px-7 py-8 text-white shadow-sm md:px-10 md:py-10">
        <div className="flex flex-wrap items-center justify-between gap-7">
          <div>
            <p className="text-sm font-medium text-white/75">Operation dashboard</p>
            <h2 className="mt-2 text-3xl font-bold md:text-4xl">
              Welcome back, {name} <span aria-hidden="true">✦</span>
            </h2>
            <p className="mt-3 text-white/80">
              Your transport, hotel and vendor work in one place.
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        {workAreas.map(({ title, description, icon: Icon, links }) => (
          <section
            key={title}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="flex items-start gap-4">
              <span className="rounded-xl bg-violet-50 p-3 text-violet-700">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-lg font-bold text-slate-900">{title}</h3>
                <p className="mt-1 text-sm text-slate-500">{description}</p>
              </div>
            </div>
            <div className="mt-6 divide-y divide-slate-100 border-t border-slate-100">
              {links.map(({ label, path }) => (
                <Link
                  key={path}
                  to={path}
                  className="flex items-center justify-between gap-3 py-3 text-sm font-medium text-slate-700 transition hover:text-violet-700"
                >
                  {label}
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
