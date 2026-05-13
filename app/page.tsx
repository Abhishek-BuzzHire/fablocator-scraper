"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import * as XLSX from "xlsx";
import { STATES } from "@/lib/states";
import { Place, ScrapeProgress } from "@/lib/types";

function deduplicatePlaces(places: Place[]): Place[] {
  const seen = new Set<string>();
  return places.filter((p) => {
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });
}

export default function Home() {
  const [selectedState, setSelectedState] = useState<string>("");
  const [selectedCity, setSelectedCity] = useState<string>("");
  const [progress, setProgress] = useState<ScrapeProgress>({
    total: 0, completed: 0, currentCity: "", results: [], errors: [], status: "idle",
  });
  const [cities, setCities] = useState<string[]>([]);
  const [loadingCities, setLoadingCities] = useState(false);
  const abortRef = useRef(false);

  useEffect(() => {
    if (!selectedState) {
      setCities([]);
      setSelectedCity("");
      setLoadingCities(false);
      return;
    }

    setLoadingCities(true);
    setCities([]);
    setSelectedCity("");
    fetch(`/api/cities?state=${selectedState}`)
      .then((r) => r.json())
      .then((data) => setCities(data.cities ?? []))
      .catch(() => setCities([]))
      .finally(() => setLoadingCities(false));
  }, [selectedState]);

  const startScrape = useCallback(async () => {
    if (!selectedState) return;
    const stateData = STATES.find((s) => s.code === selectedState);
    if (!stateData) return;
    const targetCities = selectedCity ? [selectedCity] : cities;

    abortRef.current = false;
    setProgress({ total: targetCities.length, completed: 0, currentCity: "", results: [], errors: [], status: "running" });

    const allPlaces: Place[] = [];
    const errors: string[] = [];

    for (let i = 0; i < targetCities.length; i++) {
      if (abortRef.current) break;
      const city = targetCities[i];
      setProgress((prev) => ({ ...prev, currentCity: city, completed: i }));

      try {
        const res = await fetch(`/api/scrape?state=${selectedState}&city=${encodeURIComponent(city)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.places?.length) {
            const filtered = data.places.filter(
              (p: Place) => p.state_code === selectedState.toLowerCase()
            );
            allPlaces.push(...filtered);
          }
        } else {
          errors.push(`${city}: HTTP ${res.status}`);
        }
      } catch {
        errors.push(`${city}: Network error`);
      }
      await new Promise((r) => setTimeout(r, 200));
    }

    setProgress((prev) => ({
      ...prev, completed: targetCities.length, currentCity: "", results: deduplicatePlaces(allPlaces), errors,
      status: abortRef.current ? "idle" : "done",
    }));
  }, [selectedState, selectedCity, cities]);

  const stopScrape = () => { abortRef.current = true; };

  const downloadXLSX = () => {
    if (!progress.results.length) return;
    const stateData = STATES.find((s) => s.code === selectedState);
    const rows = progress.results.map((p) => ({
      ID: p.id, Name: p.name, Street: p.street?.trim(), City: p.city,
      State: p.state, ZIP: p.zip, Phone: p.phone, Website: p.website,
      Latitude: p.lat, Longitude: p.lng,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [{ wch: 8 }, { wch: 40 }, { wch: 35 }, { wch: 20 }, { wch: 12 }, { wch: 10 }, { wch: 16 }, { wch: 40 }, { wch: 10 }, { wch: 10 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Fabricators");
    const filename = `fablocator_${stateData?.name.replace(/\s+/g, "_")}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, filename);
  };

  const pct = progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;
  const stateData = STATES.find((s) => s.code === selectedState);
  const isRunning = progress.status === "running";
  const isDone = progress.status === "done";

  return (
    <main className="min-h-screen bg-[#0a0a0f] text-white">
      <div className="border-b border-white/10 bg-[#0d0d14]">
        <div className="max-w-4xl mx-auto px-6 py-5 flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-amber-500 flex items-center justify-center text-black font-bold text-sm">F</div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Fablocator Scraper</h1>
            <p className="text-xs text-white/40">Stone fabricator data extractor</p>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-10 space-y-6">
        {/* Step 1 */}
        <div className="bg-white/5 border border-white/10 rounded-xl p-6 space-y-4">
          <div>
            <p className="text-xs font-semibold text-white/40 uppercase tracking-widest">Step 1</p>
            <p className="text-base font-medium mt-0.5">Select a State</p>
          </div>
          <select
            value={selectedState}
            onChange={(e) => { setSelectedState(e.target.value); setSelectedCity(""); setProgress({ total: 0, completed: 0, currentCity: "", results: [], errors: [], status: "idle" }); }}
            disabled={isRunning}
            className="w-full bg-[#0a0a0f] border border-white/20 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-amber-500 transition-colors disabled:opacity-50"
          >
            <option value="">— Choose a state —</option>
            {STATES.map((s) => (
              <option key={s.code} value={s.code}>{s.name}</option>
            ))}
          </select>
          {stateData && !isRunning && (
            <p className="text-xs text-white/40">
              {loadingCities
                ? "Loading cities…"
                : <>Will query <span className="text-amber-400 font-medium">{cities.length}</span> cities for <span className="text-amber-400 font-medium">{stateData.name}</span></>
              }
            </p>
          )}
        </div>

        {/* Step 2 */}
        <div className="bg-white/5 border border-white/10 rounded-xl p-6 space-y-4">
          <div>
            <p className="text-xs font-semibold text-white/40 uppercase tracking-widest">Step 2</p>
            <p className="text-base font-medium mt-0.5">Select a City (Optional)</p>
          </div>
          <select
            value={selectedCity}
            onChange={(e) => { setSelectedCity(e.target.value); setProgress({ total: 0, completed: 0, currentCity: "", results: [], errors: [], status: "idle" }); }}
            disabled={!selectedState || isRunning || loadingCities || cities.length === 0}
            className="w-full bg-[#0a0a0f] border border-white/20 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-amber-500 transition-colors disabled:opacity-50"
          >
            <option value="">— All cities (default) —</option>
            {cities.map((city) => (
              <option key={city} value={city}>{city}</option>
            ))}
          </select>
          {selectedState && !loadingCities && cities.length > 0 && !isRunning && (
            <p className="text-xs text-white/40">
              {selectedCity
                ? <>Will query only <span className="text-amber-400 font-medium">{selectedCity}</span> in <span className="text-amber-400 font-medium">{stateData?.name}</span></>
                : <>No city selected — will query <span className="text-amber-400 font-medium">all {cities.length}</span> cities in <span className="text-amber-400 font-medium">{stateData?.name}</span></>
              }
            </p>
          )}
        </div>

        {/* Step 3 */}
        <div className="bg-white/5 border border-white/10 rounded-xl p-6 space-y-4">
          <div>
            <p className="text-xs font-semibold text-white/40 uppercase tracking-widest">Step 3</p>
            <p className="text-base font-medium mt-0.5">Run Scraper</p>
          </div>
          <div className="flex gap-3">
            <button onClick={startScrape} disabled={!selectedState || isRunning || loadingCities || cities.length === 0}
              className="flex-1 bg-amber-500 hover:bg-amber-400 disabled:bg-white/10 disabled:text-white/30 text-black font-semibold rounded-lg py-3 text-sm transition-colors">
              {isRunning ? "Scraping…" : "Start Scraping"}
            </button>
            {isRunning && (
              <button onClick={stopScrape}
                className="px-5 bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 rounded-lg text-sm transition-colors">
                Stop
              </button>
            )}
          </div>
          {(isRunning || isDone || progress.status === "idle" && progress.completed > 0) && progress.total > 0 && (
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-white/50">
                <span>{isRunning ? <>Fetching: <span className="text-white/80">{progress.currentCity}</span></> : <span className="text-green-400">✓ Complete</span>}</span>
                <span>{progress.completed} / {progress.total} cities</span>
              </div>
              <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-amber-500 rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
              </div>
              <div className="flex gap-6 text-xs text-white/50">
                <span>Found: <span className="text-white font-medium">{progress.results.length}</span> fabricators</span>
                {progress.errors.length > 0 && <span className="text-red-400">Errors: {progress.errors.length}</span>}
              </div>
            </div>
          )}
        </div>

        {/* Step 4 */}
        {isDone && progress.results.length > 0 && (
          <div className="bg-white/5 border border-white/10 rounded-xl p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold text-white/40 uppercase tracking-widest">Step 4</p>
              <p className="text-base font-medium mt-0.5">Download Results</p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Total Fabricators", value: progress.results.length },
                { label: "Cities Scraped", value: progress.completed },
                { label: "With Websites", value: progress.results.filter((p) => p.website).length },
              ].map(({ label, value }) => (
                <div key={label} className="bg-white/5 rounded-lg p-4">
                  <div className="text-2xl font-bold text-amber-400">{value}</div>
                  <div className="text-xs text-white/50 mt-1">{label}</div>
                </div>
              ))}
            </div>
            <button onClick={downloadXLSX}
              className="w-full bg-green-600 hover:bg-green-500 text-white font-semibold rounded-lg py-3 text-sm transition-colors flex items-center justify-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Download XLSX — {stateData?.name}
            </button>
            <div className="border border-white/10 rounded-lg overflow-hidden">
              <div className="bg-white/5 px-4 py-2.5 text-xs font-semibold text-white/40 uppercase tracking-wider">Preview (first 5 results)</div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-white/10">
                      {["Name", "City", "Phone", "Website"].map((h) => (
                        <th key={h} className="text-left px-4 py-2.5 text-white/40 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {progress.results.slice(0, 5).map((p) => (
                      <tr key={p.id} className="border-b border-white/5 hover:bg-white/5">
                        <td className="px-4 py-2.5 text-white/80 max-w-[180px] truncate">{p.name}</td>
                        <td className="px-4 py-2.5 text-white/60">{p.city}</td>
                        <td className="px-4 py-2.5 text-white/60">{p.phone || "—"}</td>
                        <td className="px-4 py-2.5 text-amber-400 max-w-[140px] truncate">
                          {p.website ? <a href={p.website} target="_blank" rel="noopener noreferrer" className="hover:underline">{p.website.replace(/^https?:\/\//, "")}</a> : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {isDone && progress.errors.length > 0 && (
          <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-4">
            <p className="text-sm font-medium text-red-400 mb-2">{progress.errors.length} cities failed to fetch</p>
            <div className="text-xs text-red-300/60 space-y-0.5 max-h-24 overflow-y-auto">
              {progress.errors.map((e, i) => <div key={i}>{e}</div>)}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
