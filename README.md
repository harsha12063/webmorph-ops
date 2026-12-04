# WebMorph Ops

A self-adapting FinTech payment operations dashboard that reshapes around what you're working on and reacts to live bank gateway outages without jumping around mid-click.

**Live App:** https://webmorph-ops.vercel.app/

---

### Why I built this
Most payment ops dashboards have one of two problems: either they dump 8 cluttered widgets into a static grid where failing transactions get buried, or auto-rearranging layouts shift right under your cursor while you're trying to click a button. 

WebMorph Ops ranks, resizes, and packs modules in real time based on your active task, live latency anomalies, and recent clicks—while keeping human brakes on every layout change.

### How it works under the hood
* **100-Point Scoring & Grid Packing (`src/engine/morphEngine.js`):** Every module is scored live using `base + task match + outage urgency + click decay + pin bonus`. High-priority cards expand, secondary context shrinks to compact view, and low-relevance noise gets tucked away inside a 12-column grid.
* **45-Second Click Decay:** Interacting with a card boosts its weight with a 45-second exponential half-life, so the layout follows your current workflow and relaxes once you move on.
* **Live Telemetry & Outage Countdown (`src/engine/telemetryStream.js`):** Simulates HDFC UPI latency and throughput on 2-second ticks. When latency spikes past `+2.5σ`, a 3-second warning lets you confirm the layout switch or hold the current screen.
* **Anti-Thrash Safety Controls:** Hovering inside any card activates **Cursor Focus Lock**, holding incoming layout shifts until your pointer leaves. Borderline scores are stabilized with `±4 pt` hysteresis, and **Layout History** lets you undo any transition in one click.

### Quick things to try on the live site
1. **Click `Simulate Outage`** in the top bar to watch the 3-second Z-score countdown promote failed UPI transactions and failover controls to the top.
2. **Toggle `Score Math (X-Ray)`** in the left sidebar (or open **Engine View**) to see the live equation on every card header and tweak the scoring weights yourself.
3. **Click `Compare Static`** to see how cluttered the exact same 8 modules look in a traditional fixed dashboard.

### Stack
* React 19 + Vite
* Tailwind CSS
* Framer Motion (`LayoutGroup` transitions)
* Lucide Icons & Web Speech API (voice task input)

### Run locally
```bash
git clone [https://github.com/harsha12063/webmorph-ops.git](https://github.com/harsha12063/webmorph-ops.git)
cd webmorph-ops
npm install
npm run dev
