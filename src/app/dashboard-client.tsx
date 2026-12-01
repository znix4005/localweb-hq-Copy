
"use client";

import { useMemo, useState } from "react";
import { createCustomer, deleteCustomer, logout } from "@/app/auth/actions";
import WebsitesPanel from "@/app/websites-panel";
import ProjectsPanel from "@/app/projects-panel";

type Customer = {
  id: string;
  name: string;
  business: string;
  email: string;
  phone: string;
};

type Website = {
  id: string;
  name: string;
  domain: string;
  status: string;
  hosting_provider: string;
  repository_url: string;
  deployment_url: string;
  customer_id: string | null;
};

type Project = {
  id: string;
  name: string;
  description: string;
  status: string;
  priority: string;
  customer_id: string | null;
  website_id: string | null;
  customer_name: string;
  website_name: string;
};

const navigation = [
  { name: "Overview", icon: "⌂" },
  { name: "Customers", icon: "♙" },
  { name: "Websites", icon: "▣" },
  { name: "Reports", icon: "▤" },
  { name: "Projects", icon: "⇄" },
  { name: "AI Assistant", icon: "✳" },
  { name: "Billing", icon: "$" },
  { name: "Settings", icon: "⚙" },
];

type ActivityItem = {
  date: string;
  icon: string;
  title: string;
  detail: string;
  amount: string;
  positive: boolean;
};

const traffic = [
  { label: "Mon", value: 88 },
  { label: "Tue", value: 65 },
  { label: "Wed", value: 47 },
  { label: "Thu", value: 34 },
  { label: "Fri", value: 23 },
  { label: "Sat", value: 15 },
];

export default function DashboardClient({
  userEmail,
  organizationName,
  initialCustomers,
  initialActivity,
  websites,
  projects,
  websiteCount,
  projectCount,
  initialError,
}: {
  userEmail: string;
  organizationName: string;
  initialCustomers: Customer[];
  initialActivity: ActivityItem[];
  websites: Website[];
  projects: Project[];
  websiteCount: number;
  projectCount: number;
  initialError?: string;
}) {
  const [activePage, setActivePage] = useState("Overview");
  const [customers] = useState<Customer[]>(initialCustomers);
  const activity = initialActivity;
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);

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
    <div className="min-h-screen bg-[#080c11] p-0 text-slate-100 md:flex md:items-center md:justify-center md:p-5 lg:p-8">
      <div className="flex min-h-screen w-full max-w-[1600px] overflow-hidden border border-white/[0.06] bg-[#10151c] shadow-2xl md:min-h-[850px] md:rounded-2xl">

        {/* SIDEBAR */}
        <aside className="flex w-[70px] shrink-0 flex-col border-r border-white/[0.06] bg-[#141a22] sm:w-[190px]">
          <div className="flex h-[76px] items-center justify-center border-b border-white/[0.06] sm:justify-start sm:px-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#25b99b] text-lg font-bold text-[#07130f]">
              L
            </div>
            <div className="ml-3 hidden sm:block">
              <p className="text-sm font-bold tracking-wide text-white">
                LOCALWEB<span className="text-[#25b99b]"> HQ</span>
              </p>
              <p className="text-[9px] uppercase tracking-[0.16em] text-slate-500">
                Management
              </p>
            </div>
          </div>

          <nav className="flex-1 space-y-2 px-2 py-6 sm:px-3">
            <p className="mb-4 hidden px-3 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-600 sm:block">
              Workspace
            </p>
            {navigation.map((item) => (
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
        <main className="min-w-0 flex-1">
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

          {activePage === "Overview" ? (
            <div className="grid min-h-[calc(100%-76px)] grid-cols-1 xl:grid-cols-[minmax(0,1.65fr)_minmax(270px,0.9fr)]">

              {/* CHARTS COLUMN */}
              <div className="min-w-0 space-y-4 border-b border-white/[0.06] p-4 sm:p-6 xl:border-b-0 xl:border-r">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">
                      Dashboard Overview
                    </p>
                    <h2 className="mt-2 text-xl font-semibold tracking-tight">
                      Welcome to LocalWeb HQ.
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Here&apos;s what&apos;s happening across your platform.
                    </p>
                  </div>
                  <span className="rounded-md border border-white/[0.07] bg-[#171e27] px-3 py-2 text-[10px] text-slate-400">
                    Development mode
                  </span>
                </div>

                {/* PERFORMANCE CHART */}
                <section className="rounded-xl border border-white/[0.06] bg-[#191f28] p-4 shadow-lg sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold">Platform Performance</h3>
                      <p className="mt-1 text-[10px] text-slate-500">
                        Website visits and activity overview
                      </p>
                    </div>
                    <span className="rounded-md bg-[#222a34] px-3 py-2 text-[10px] text-slate-400">
                      Last 7 days⌄
                    </span>
                  </div>

                  <div className="mt-5 flex items-center gap-4 text-[10px] text-slate-400">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#25b99b]" />
                      Website visits
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#d58b79]" />
                      New customers
                    </span>
                  </div>

                  <div className="mt-4 overflow-hidden">
                    <svg viewBox="0 0 600 230" className="w-full" role="img" aria-label="Illustrative platform performance chart">
                      {[35, 80, 125, 170, 210].map((y) => (
                        <g key={y}>
                          <line x1="42" y1={y} x2="585" y2={y} stroke="#ffffff" strokeOpacity=".07" strokeDasharray="3 5" />
                        </g>
                      ))}
                      <g fill="#647080" fontSize="10">
                        <text x="5" y="38">100</text>
                        <text x="12" y="83">75</text>
                        <text x="12" y="128">50</text>
                        <text x="12" y="173">25</text>
                        <text x="18" y="213">0</text>
                      </g>
                      <path d="M45 65 L135 98 L225 98 L315 145 L405 176 L495 115 L575 151" fill="none" stroke="#25b99b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M45 128 L135 160 L225 124 L315 150 L405 181 L495 166 L575 158" fill="none" stroke="#d58b79" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M45 65 L135 98 L225 98 L315 145 L405 176 L495 115 L575 151 L575 210 L45 210Z" fill="#25b99b" opacity=".055" />
                      {[ [45,65],[135,98],[225,98],[315,145],[405,176],[495,115],[575,151] ].map(([x,y]) => (
                        <circle key={`${x}-${y}`} cx={x} cy={y} r="4" fill="#25b99b" stroke="#191f28" strokeWidth="2" />
                      ))}
                      {[ [45,128],[135,160],[225,124],[315,150],[405,181],[495,166],[575,158] ].map(([x,y]) => (
                        <circle key={`${x}-${y}`} cx={x} cy={y} r="3.5" fill="#d58b79" stroke="#191f28" strokeWidth="2" />
                      ))}
                      <g fill="#778291" fontSize="10" textAnchor="middle">
                        <text x="45" y="227">Mon</text>
                        <text x="135" y="227">Tue</text>
                        <text x="225" y="227">Wed</text>
                        <text x="315" y="227">Thu</text>
                        <text x="405" y="227">Fri</text>
                        <text x="495" y="227">Sat</text>
                        <text x="575" y="227">Sun</text>
                      </g>
                    </svg>
                  </div>
                  <p className="mt-2 text-[9px] text-slate-600">
                    Illustrative chart — live analytics will be connected later.
                  </p>
                </section>

                {/* TRAFFIC CHART */}
                <section className="rounded-xl border border-white/[0.06] bg-[#191f28] p-4 shadow-lg sm:p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold">Website Activity</h3>
                      <p className="mt-1 text-[10px] text-slate-500">
                        Weekly activity distribution
                      </p>
                    </div>
                    <span className="rounded-md bg-[#222a34] px-3 py-2 text-[10px] text-slate-400">
                      This week⌄
                    </span>
                  </div>

                  <div className="mt-6 flex h-[190px] items-end justify-around gap-3 border-b border-white/[0.07] px-2">
                    {traffic.map((item) => (
                      <div key={item.label} className="flex h-full flex-1 flex-col items-center justify-end gap-3">
                        <div className="flex h-full w-full items-end justify-center">
                          <div
                            className="w-full max-w-[42px] rounded-t-sm bg-[#25b99b] opacity-90 transition hover:opacity-100"
                            style={{ height: `${item.value}%` }}
                          />
                        </div>
                        <span className="pb-2 text-[10px] text-slate-500">{item.label}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-[9px] text-slate-600">
                    Sample visualization — actual website metrics are not connected yet.
                  </p>
                </section>

                {/* SUMMARY */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {[
                    ["Customers", customers.length],
                    ["Websites", websiteCount],
                    ["Projects", projectCount],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded-lg border border-white/[0.06] bg-[#191f28] p-4">
                      <p className="text-[10px] text-slate-500">{label}</p>
                      <p className="mt-2 text-xl font-semibold">{value}</p>
                    </div>
                  ))}
                </div>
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
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[10px] text-slate-500">Application</span>
                    <span className="flex items-center gap-2 text-[9px] text-[#25b99b]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#25b99b]" />
                      Running
                    </span>
                  </div>
                  <p className="mt-2 text-[9px] text-slate-600">
                    Other integrations will appear here as they are connected.
                  </p>
                </div>
              </aside>
            </div>
          ) : activePage === "Websites" ? (
            <WebsitesPanel
              websites={websites}
              customers={customers.map((customer) => ({ id: customer.id, name: customer.business }))}
            />
          ) : activePage === "Projects" ? (
            <ProjectsPanel
              projects={projects}
              customers={customers.map((customer) => ({ id: customer.id, name: customer.business }))}
              websites={websites.map((website) => ({ id: website.id, name: website.name }))}
            />
          ) : activePage === "Customers" ? (
            <div className="p-5 sm:p-8">
              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">
                    Workspace Management
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold">Customers</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Manage your customer directory.
                  </p>
                </div>
                <button onClick={() => setShowForm(true)} className="rounded-lg bg-[#25b99b] px-4 py-3 text-xs font-semibold text-[#07130f] hover:bg-[#39d0af]">
                  + Add Customer
                </button>
              </div>

              <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  ["Total Customers", customers.length],
                  ["Active Customers", customers.length],
                  ["Websites", websiteCount],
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
                    placeholder="Search customers..."
                    className="w-full rounded-lg border border-white/[0.08] bg-[#111720] px-4 py-3 text-xs outline-none focus:border-[#25b99b]"
                  />
                </div>
                {filteredCustomers.length === 0 ? (
                  <div className="p-14 text-center">
                    <p className="text-sm font-medium">No customers yet</p>
                    <p className="mt-2 text-xs text-slate-500">Add your first customer to get started.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-[9px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="p-4">Name</th>
                          <th className="p-4">Business</th>
                          <th className="p-4">Email</th>
                          <th className="p-4">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCustomers.map((customer) => (
                          <tr key={customer.id} className="border-t border-white/[0.06]">
                            <td className="p-4">{customer.name}</td>
                            <td className="p-4 text-slate-400">{customer.business}</td>
                            <td className="p-4 text-slate-400">{customer.email}</td>
                            <td className="p-4">
                              <form action={deleteCustomer}>
                                <input type="hidden" name="customerId" value={customer.id} />
                                <button type="submit" className="text-red-400">Delete</button>
                              </form>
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

      {/* ADD CUSTOMER MODAL */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#191f28] p-6 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h3 className="font-semibold">Add Customer</h3>
                <p className="mt-1 text-[10px] text-slate-500">Enter customer details below.</p>
              </div>
              <button onClick={() => setShowForm(false)} className="text-xl text-slate-400">×</button>
            </div>
            <form action={createCustomer} className="space-y-4">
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
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
