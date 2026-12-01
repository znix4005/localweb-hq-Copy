
"use client";

import { useEffect, useMemo, useState } from "react";
import { createCustomer as createBusiness, deleteCustomer as deleteBusiness, updateCustomer, logout } from "@/app/auth/actions";
import UsersPanel from "@/app/users-panel";
import ImportCsvPanel from "@/app/import-csv-panel";
import ProspectsPanel from "@/app/prospects-panel";
import WebsiteServicesPanel from "@/app/website-services-panel";
import PaymentsPanel from "@/app/payments-panel";
import CustomerPortalAccess from "@/app/customer-portal-access";

type Customer = {
  id: string;
  name: string;
  business: string;
  email: string;
  phone: string;
  status: string;
  notes: string;
};

type Prospect = { id:string; business:string; contact_name:string; email:string; phone:string; website:string; address:string; industry:string; lead_source:string; prospect_stage:string; follow_up_date:string; notes:string };
type WebsiteService = { id:string; customer_id:string; business_name:string; contact_name:string; email:string; domain:string; hosting_provider:string; domain_registrar:string; stage:string; payment_status:string; price:number|null; stripe_checkout_url:string; stripe_reference:string; maintenance_enabled:boolean; maintenance_due_date:string; domain_renewal_date:string; next_follow_up:string; notes:string; updated_at:string };
type BusinessOption = { id:string; name:string; contact_name:string; email:string };
type Payment = { id:string; business_name:string; amount_total:number; amount_refunded:number; currency:string; status:string; payment_type:string; payment_stage:string; description:string; created_at:string; paid_at:string|null };
type BillingSubscription = { id:string; business_name:string; product_type:string; status:string; price_amount:number|null; currency:string; interval:string|null; current_period_end:string|null; cancel_at_period_end:boolean };

const navigation = [
  { name: "Dashboard", icon: "⌂" },
  { name: "Businesses", icon: "♙" },
  { name: "Prospects", icon: "◎" },
  { name: "Website Services", icon: "▣" },
  { name: "Payments", icon: "$" },
  { name: "Users", icon: "♙" },
];

type ActivityItem = {
  date: string;
  icon: string;
  title: string;
  detail: string;
  amount: string;
  positive: boolean;
};

export default function DashboardClient({
  userEmail,
  isOwner,
  canManage,
  organizationName,
  initialCustomers,
  initialProspects,
  initialWebsiteServices,
  businessOptions,
  initialPayments,
  initialSubscriptions,
  stripeConfigured,
  initialActivity,
  initialError,
  initialPage,
}: {
  userEmail: string;
  isOwner: boolean;
  canManage: boolean;
  organizationName: string;
  initialCustomers: Customer[];
  initialProspects: Prospect[];
  initialWebsiteServices: WebsiteService[];
  businessOptions: BusinessOption[];
  initialPayments: Payment[];
  initialSubscriptions: BillingSubscription[];
  stripeConfigured: boolean;
  initialActivity: ActivityItem[];
  initialError?: string;
  initialPage: string;
}) {
  const [activePage, setActivePage] = useState(initialPage);
  const [customers] = useState<Customer[]>(initialCustomers);
  const activity = initialActivity;
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [systemStatus, setSystemStatus] = useState({ application: "checking", database: "checking" });

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (active && response.ok) {
          setSystemStatus({ application: data.application || "online", database: data.database || "unknown" });
        } else if (active) {
          setSystemStatus({ application: "online", database: "error" });
        }
      })
      .catch(() => {
        if (active) setSystemStatus({ application: "error", database: "unknown" });
      });
    return () => { active = false; };
  }, []);
  const filteredCustomers = useMemo(
    () =>
      customers.filter((customer) =>
        `${customer.name} ${customer.business} ${customer.email}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [customers, search]
  );

  return (
    <div className="min-h-screen w-full bg-[#080c11] p-0 text-slate-100">
      <div className="flex h-screen w-full max-w-none overflow-hidden border-0 bg-[#10151c] shadow-none">

        {/* SIDEBAR */}
        <aside className="sticky top-0 flex h-screen w-[70px] shrink-0 flex-col border-r border-white/[0.06] bg-[#141a22] sm:w-[190px]">
          <div className="flex h-[76px] items-center justify-center border-b border-white/[0.06] sm:justify-start sm:px-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#25b99b] text-lg font-bold text-[#07130f]">
              L
            </div>
            <div className="ml-3 hidden sm:block">
              <p className="text-sm font-bold tracking-wide text-white">
                LOCALWEB<span className="text-[#25b99b]"> HQ</span>
              </p>
              <p className="text-[9px] uppercase tracking-[0.16em] text-slate-500">
                Website Tracking
              </p>
            </div>
          </div>

          <nav className="flex-1 space-y-2 px-2 py-6 sm:px-3">
            <p className="mb-4 hidden px-3 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-600 sm:block">
              Workspace
            </p>
            {navigation.filter((item) => item.name !== "Users" || isOwner).map((item) => (
              <button
                key={item.name}
                onClick={() => setActivePage(item.name)}
                title={item.name}
                className={`flex w-full items-center justify-center gap-3 rounded-lg px-2 py-3 text-left transition sm:justify-start sm:px-3 ${
                  activePage === item.name
                    ? "bg-[#25b99b] text-[#06140f] shadow-lg shadow-emerald-950/20"
                    : "text-slate-500 hover:bg-white/[0.05] hover:text-white"
                }`}
              >
                <span className="w-5 text-center text-lg leading-none">{item.icon}</span>
                <span className="hidden text-xs font-medium sm:block">{item.name}</span>
              </button>
            ))}
          </nav>

          <div className="px-2 pb-4 sm:px-3">
            <button
              onClick={() => setActivePage("Import CSV")}
              title="Import CSV"
              className={`flex w-full items-center justify-center gap-3 rounded-lg border px-2 py-3 text-left text-xs font-semibold transition sm:justify-start sm:px-3 ${
                activePage === "Import CSV"
                  ? "border-[#25b99b] bg-[#25b99b] text-[#06140f]"
                  : "border-[#25b99b]/30 bg-[#25b99b]/10 text-[#7ce2c9] hover:bg-[#25b99b]/20"
              }`}
            >
              <span className="w-5 text-center text-lg leading-none">⇧</span>
              <span className="hidden sm:block">Import CSV</span>
            </button>
          </div>

          <div className="border-t border-white/[0.06] p-3">
            <form action={logout}>
              <button type="submit" className="flex w-full items-center justify-center gap-3 rounded-lg px-2 py-3 text-slate-500 hover:bg-white/[0.05] hover:text-white sm:justify-start sm:px-3">
                <span className="text-lg">↪</span>
                <span className="hidden text-xs sm:block">Sign out</span>
              </button>
            </form>
          </div>
        </aside>

        {/* MAIN */}
        <main className="h-screen min-w-0 flex-1 overflow-y-auto">
          <header className="flex h-[76px] items-center justify-between border-b border-white/[0.06] px-5 sm:px-7">
            <div>
              <p className="text-[10px] text-slate-500">
                LOCALWEB HQ / {organizationName.toUpperCase()}
              </p>
              <h1 className="mt-1 text-sm font-semibold text-white">
                {activePage}
              </h1>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-2 rounded-full border border-white/[0.07] px-3 py-2 sm:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-[#25b99b]" />
                <span className="text-[10px] text-slate-400">Local environment</span>
              </div>
              <div title={userEmail} className="flex h-8 w-8 items-center justify-center rounded-full border border-[#25b99b]/30 bg-[#25b99b]/10 text-xs font-bold text-[#25b99b]">
                {userEmail.charAt(0).toUpperCase()}
              </div>
            </div>
          </header>

          {initialError && (
            <div className="mx-5 mt-4 rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-300 sm:mx-7">
              {initialError}
            </div>
          )}

          {activePage === "Dashboard" ? (
            <div className="grid min-h-[calc(100%-76px)] grid-cols-1 xl:grid-cols-[minmax(0,1.65fr)_minmax(270px,0.9fr)]">

              {/* DASHBOARD OVERVIEW */}
              <div className="min-w-0 space-y-4 border-b border-white/[0.06] p-4 sm:p-6 xl:border-b-0 xl:border-r">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">Dashboard Overview</p>
                    <h2 className="mt-2 text-xl font-semibold tracking-tight">Welcome to LocalWeb HQ.</h2>
                    <p className="mt-1 text-xs text-slate-500">Your business and prospect workspace at a glance.</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-white/[0.06] bg-[#191f28] p-4">
                    <p className="text-[10px] text-slate-500">Businesses</p>
                    <p className="mt-2 text-2xl font-semibold">{customers.length}</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-[#191f28] p-4">
                    <p className="text-[10px] text-slate-500">Prospects</p>
                    <p className="mt-2 text-2xl font-semibold">{initialProspects.length}</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-[#191f28] p-4">
                    <p className="text-[10px] text-slate-500">Active Businesses</p>
                    <p className="mt-2 text-2xl font-semibold">{customers.filter((customer) => customer.status === "active").length}</p>
                  </div>
                </div>
                <section className="rounded-xl border border-white/[0.06] bg-[#191f28] p-5">
                  <h3 className="text-sm font-semibold">Workspace</h3>
                  <p className="mt-2 text-xs leading-6 text-slate-400">Manage your business contacts, track potential customers, and import prospect lists from one place.</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button onClick={() => setActivePage("Businesses")} className="rounded-lg border border-[#25b99b]/30 px-3 py-2 text-[10px] text-[#7ce2c9]">View businesses</button>
                    <button onClick={() => setActivePage("Prospects")} className="rounded-lg border border-[#25b99b]/30 px-3 py-2 text-[10px] text-[#7ce2c9]">View prospects</button>
                    <button onClick={() => setActivePage("Import CSV")} className="rounded-lg border border-[#25b99b]/30 px-3 py-2 text-[10px] text-[#7ce2c9]">Import CSV</button>
                  </div>
                </section>
              </div>

              {/* ACTIVITY COLUMN */}
              <aside className="min-w-0 bg-[#131a23]">
                <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-6">
                  <div>
                    <h3 className="text-base font-semibold">Activity</h3>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Platform updates and events
                    </p>
                  </div>
                  <button className="rounded-md bg-[#202833] px-3 py-2 text-[10px] text-slate-400">
                    All activity⌄
                  </button>
                </div>

                <div className="space-y-6 p-5">
                  {activity.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      No activity recorded yet. Changes to your workspace will appear here.
                    </p>
                  ) : activity.map((item, index) => (
                    <div key={index}>
                      <p className="mb-3 text-[9px] font-semibold tracking-[0.12em] text-slate-600">
                        {item.date}
                      </p>
                      <div className="flex items-start gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-[#202833] text-sm text-[#25b99b]">
                          {item.icon}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-medium text-slate-200">
                            {item.title}
                          </p>
                          <p className="mt-1 text-[9px] text-slate-500">
                            {item.detail}
                          </p>
                        </div>
                        <span className={`pt-1 text-[9px] font-semibold ${item.positive ? "text-[#25b99b]" : "text-slate-500"}`}>
                          {item.amount}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mx-5 mb-5 rounded-lg border border-white/[0.06] bg-[#191f28] p-4">
                  <p className="text-[10px] font-semibold text-slate-300">
                    LocalWeb HQ System
                  </p>
                  {([["Application", systemStatus.application], ["Database", systemStatus.database]] as const).map(([label, status]) => (
                    <div key={label} className="mt-3 flex items-center justify-between">
                      <span className="text-[10px] text-slate-500">{label}</span>
                      <span className={`flex items-center gap-2 text-[9px] ${status === "online" ? "text-[#25b99b]" : status === "checking" ? "text-slate-400" : "text-amber-300"}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${status === "online" ? "bg-[#25b99b]" : status === "checking" ? "bg-slate-500" : "bg-amber-400"}`} />
                        {status === "online" ? "Online" : status === "checking" ? "Checking" : status === "error" ? "Error" : "Offline"}
                      </span>
                    </div>
                  ))}
                  <p className="mt-2 text-[9px] text-slate-600">Live checks from this app session.</p>
                </div>
              </aside>
            </div>
          ) : activePage === "Import CSV" ? (
            <ImportCsvPanel canManage={canManage} />
          ) : activePage === "Import CSV - Legacy" ? (
            <div className="space-y-6 p-5 sm:p-8">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">Workspace tools</p>
                <h2 className="mt-2 text-2xl font-semibold">Import businesses from CSV</h2>
                <p className="mt-2 max-w-2xl text-xs leading-6 text-slate-400">Prepare your spreadsheet in Google Sheets or Excel using the exact column headers below. Download the starter file, fill in one business per row, and keep the first row as the header.</p>
              </div>
              <section className="rounded-xl border border-white/[0.07] bg-[#191f28] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h3 className="text-sm font-semibold">Business CSV template</h3><p className="mt-1 text-[10px] text-slate-500">A blank spreadsheet with the required column names.</p></div>
                  <a href="/business-import-template.csv" download className="rounded-lg bg-[#25b99b] px-4 py-3 text-xs font-semibold text-[#07130f] hover:bg-[#39d0af]">↓ Download CSV template</a>
                </div>
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left text-xs">
                    <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="p-3">Column header</th><th className="p-3">What to enter</th><th className="p-3">Required?</th></tr></thead>
                    <tbody className="text-slate-300">
                      {[
                        ["business_name","Business or company name","Yes"],
                        ["contact_name","Main contact person","Yes"],
                        ["email","Contact email address","No"],
                        ["phone","Contact phone number","No"],
                        ["status","active, prospect, or inactive","No — defaults to prospect"],
                        ["notes","Internal notes about the business","No"],
                      ].map(([field,description,required]) => <tr key={field} className="border-t border-white/[0.06]"><td className="p-3 font-mono text-[#7ce2c9]">{field}</td><td className="p-3">{description}</td><td className="p-3">{required}</td></tr>)}
                    </tbody>
                  </table>
                </div>
              </section>
              <section className="rounded-xl border border-white/[0.07] bg-[#191f28] p-5">
                <h3 className="text-sm font-semibold">Example spreadsheet row</h3>
                <div className="mt-3 overflow-x-auto rounded-lg bg-[#10151c] p-3">
                  <code className="whitespace-nowrap text-[10px] text-[#7ce2c9]">business_name,contact_name,email,phone,status,notes</code>
                  <p className="mt-3 whitespace-nowrap text-[10px] text-slate-300">Example Cafe,Jamie Smith,jamie@example.com,(270) 555-0100,prospect,Interested in a new website</p>
                </div>
                <ul className="mt-4 list-disc space-y-2 pl-5 text-[11px] leading-5 text-slate-400">
                  <li>Use one row per business. Do not rename or remove the header row.</li>
                  <li>Save or download the spreadsheet as a comma-separated values (.csv) file.</li>
                  <li>Use status values <span className="text-slate-200">active</span>, <span className="text-slate-200">prospect</span>, or <span className="text-slate-200">inactive</span>.</li>
                  <li>Leave unknown details blank. Do not put multiple businesses in one row.</li>
                </ul>
              </section>
              <p className="text-[10px] text-amber-300">CSV upload and database importing will be connected next. This page currently provides the approved spreadsheet format and downloadable template.</p>
            </div>
          ) : activePage === "Prospects" ? (
            <ProspectsPanel prospects={initialProspects} canManage={canManage} />
          ) : activePage === "Website Services" ? (
            <WebsiteServicesPanel records={initialWebsiteServices} businesses={businessOptions} canManage={canManage} />
          ) : activePage === "Payments" ? (
            <PaymentsPanel payments={initialPayments} subscriptions={initialSubscriptions} connected={stripeConfigured} />
          ) : activePage === "Users" && isOwner ? (
            <UsersPanel />
          ) : activePage === "Businesses" ? (
            <div className="p-5 sm:p-8">
              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">
                    Workspace Management
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold">Businesses</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Manage the businesses you work with, their contacts, and contact information.
                  </p>
                </div>
                {canManage && <button onClick={() => setShowForm(true)} className="rounded-lg bg-[#25b99b] px-4 py-3 text-xs font-semibold text-[#07130f] hover:bg-[#39d0af]">
                  + Add Business
                </button>}
              </div>

              <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  ["Total Businesses", customers.length],
                  ["Active Businesses", customers.filter((customer) => customer.status === "active").length],
                ].map(([label, value]) => (
                  <div key={String(label)} className="rounded-xl border border-white/[0.06] bg-[#191f28] p-5">
                    <p className="text-[10px] text-slate-500">{label}</p>
                    <p className="mt-3 text-2xl font-semibold">{value}</p>
                  </div>
                ))}
              </div>

              <section className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#191f28]">
                <div className="border-b border-white/[0.06] p-4">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search businesses or contacts..."
                    className="w-full rounded-lg border border-white/[0.08] bg-[#111720] px-4 py-3 text-xs outline-none focus:border-[#25b99b]"
                  />
                </div>
                {filteredCustomers.length === 0 ? (
                  <div className="p-14 text-center">
                    <p className="text-sm font-medium">No businesses yet</p>
                    <p className="mt-2 text-xs text-slate-500">Add your first business to get started.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-[9px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="p-4">Business</th>
                          <th className="p-4">Primary Contact</th>
                          <th className="p-4">Email</th>
                          <th className="p-4">Phone</th>
                          <th className="p-4">Status</th>
                          <th className="p-4">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCustomers.map((customer) => (
                          <tr key={customer.id} className="border-t border-white/[0.06]">
                            <td className="p-4 font-medium">{customer.business}</td>
                            <td className="p-4 text-slate-400">{customer.name}</td>
                            <td className="p-4 text-slate-400">{customer.email || "—"}</td>
                            <td className="p-4 text-slate-400">{customer.phone || "—"}</td>
                            <td className="p-4"><span className="rounded-full bg-white/[0.06] px-2 py-1 text-[9px] capitalize text-slate-300">{customer.status}</span></td>
                            <td className="p-4">
                              {canManage && <details className="mb-3">
                                <summary className="cursor-pointer text-[10px] text-[#25b99b]">Edit details</summary>
                                <form action={updateCustomer} className="mt-3 min-w-[220px] space-y-2">
                                  <input type="hidden" name="returnTo" value="Businesses" />
                                  <input type="hidden" name="customerId" value={customer.id} />
                                  <input name="businessName" required defaultValue={customer.business} aria-label="Business name" className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]" />
                                  <input name="contactName" required defaultValue={customer.name} aria-label="Contact name" className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]" />
                                  <input name="email" type="email" defaultValue={customer.email} aria-label="Email" className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]" />
                                  <input name="phone" defaultValue={customer.phone} aria-label="Phone" className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]" />
                                  <select name="status" defaultValue={customer.status} className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]"><option value="active">Active</option><option value="inactive">Inactive</option><option value="prospect">Prospect</option></select>
                                  <textarea name="notes" defaultValue={customer.notes} rows={3} maxLength={4000} placeholder="Internal notes" className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]" />
                                  <button className="rounded bg-[#25b99b] px-3 py-2 text-[10px] font-semibold text-[#07130f]">Save changes</button>
                                </form>
                              </details>}
                              {isOwner && <a href={`/admin/customer-preview/${customer.id}`} className="mb-2 inline-flex rounded-md border border-[#25b99b]/30 px-2.5 py-2 text-[10px] font-medium text-[#7ce2c9] hover:bg-[#25b99b]/10">Preview customer portal ↗</a>}
                              {isOwner && <CustomerPortalAccess customerId={customer.id} email={customer.email} />}
                              {canManage && <form action={deleteBusiness}>
                                <input type="hidden" name="returnTo" value="Businesses" />
                                <input type="hidden" name="customerId" value={customer.id} />
                                <button type="submit" className="text-red-400">Delete</button>
                              </form>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          ) : (
            <div className="flex min-h-[500px] flex-col items-center justify-center p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#25b99b]/20 bg-[#25b99b]/10 text-2xl text-[#25b99b]">
                ✳
              </div>
              <h2 className="mt-5 text-xl font-semibold">{activePage}</h2>
              <p className="mt-2 max-w-sm text-xs leading-6 text-slate-500">
                This module will be built and connected as we develop the LocalWeb HQ platform.
              </p>
            </div>
          )}
        </main>
      </div>

      {/* ADD BUSINESS MODAL */}
      {showForm && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#191f28] p-6 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h3 className="font-semibold">Add Business</h3>
                <p className="mt-1 text-[10px] text-slate-500">Enter the business and its primary contact details.</p>
              </div>
              <button onClick={() => setShowForm(false)} className="text-xl text-slate-400">×</button>
            </div>
            <form action={createBusiness} className="space-y-4">
              <input type="hidden" name="returnTo" value="Businesses" />
              {[
                ["contactName", "Contact Name", "John Smith"],
                ["businessName", "Business Name", "Business name"],
                ["email", "Email Address", "name@example.com"],
                ["phone", "Phone Number", "(270) 555-0100"],
              ].map(([key, label, placeholder]) => (
                <label key={key} className="block">
                  <span className="mb-2 block text-[10px] text-slate-400">{label}</span>
                  <input
                    required={key !== "phone"}
                    name={key}
                    type={key === "email" ? "email" : "text"}
                    placeholder={placeholder}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]"
                  />
                </label>
              ))}
              <div className="flex justify-end gap-3 pt-3">
                <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-white/10 px-4 py-2.5 text-xs text-slate-400">
                  Cancel
                </button>
                <button type="submit" className="rounded-lg bg-[#25b99b] px-5 py-2.5 text-xs font-semibold text-[#07130f]">
                  Save Business
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
