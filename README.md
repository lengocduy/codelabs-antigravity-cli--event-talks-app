# BigQuery Release Notes Dashboard & Share Tracker

A premium web application that fetches Google Cloud BigQuery Release Notes, parses updates into fine-grained cards, provides advanced search/filtering, and lets users compose and share custom tweets or tweet threads directly on X (formerly Twitter).

```mermaid
graph TD
    A[Google Cloud Feed XML] -->|Fetched via requests| B[Flask Server: app.py]
    B -->|Parsed via BeautifulSoup4| C[Structured JSON API /api/updates]
    C -->|Bypass Cache or Load Cached| D[Frontend: main.js]
    D -->|Populates| E[Responsive Timeline UI]
    E -->|Select Updates| F[Tweet Composer Modal]
    F -->|Customize Draft & Hashtags| G[X Web Intent / Clipboard Copy]
```

## Key Features Implemented

1. **Intelligent Atom Feed Parsing**:
   - Google BigQuery groups all updates for a single day into one XML entry.
   - The Flask backend splits these entries into **individual, granular updates** based on `<h3>` tags (e.g., _Feature_, _Issue_, _Change_, _Deprecation_, _Notice_).
   - Resolves all relative URLs to absolute Google Cloud documentation URLs automatically.

2. **Snappy Cache Management**:
   - Implemented an in-memory caching system (10-minute lifetime) on the backend to avoid hitting Google's servers unnecessarily.
   - Manual refresh via the UI's **Refresh Feed** button bypasses the cache to fetch fresh data instantly.

3. **High-Fidelity UI/UX**:
   - Styled with a sleek, dark obsidian theme incorporating dynamic radial glows, technical grids, custom animations, and CSS variables.
   - Custom badges indicating update severity/type (Features, Changes, Issues, Deprecations, Notices).
   - Real-time search highlighting and filter chips for quick navigation.
   - Elegant skeleton loaders shown during fetch times instead of default text.

4. **Advanced Tweet & Thread Composer**:
   - **X Web Intent Integration**: Automatically formats selected updates with appropriate titles, links, and hashtags, launching X for instant posting.
   - **Selection Mode**: Enables checking multiple cards to draft either a combined single summary tweet or convert them into a structured **Twitter Thread**.
   - **Circular Character Counter**: Emulates the native Twitter experience by providing a live circular gauge indicating the remaining character count (taking standard 23-character t.co link wrapping rules into account).
   - **Interactive Hashtag Bar**: Toggle hashtag chips (`#BigQuery`, `#GoogleCloud`, `#DataEngineering`) that dynamically update the draft text in real time.

---

## File Registry

Please review the developed project files below:

- **Backend Entry Point**: [app.py](./app.py) — Handles routing, feed fetching, BeautifulSoup parsing, and API delivery.
- **HTML UI Skeleton**: [templates/index.html](./templates/index.html) — Structured document with toolbar, timeline cards grid, stats header, composer modal, and toast containers.
- **Styling Sheets**: [static/css/style.css](./static/css/style.css) — Custom stylesheet providing obsidian dark-theme grid, responsive timelines, glassmorphism, counters, and alerts.
- **Frontend Controller**: [static/js/main.js](./static/js/main.js) — Manages API requests, rendering, filtering, selection modes, and tweet generation.
- **Python Requirements**: [requirements.txt](./requirements.txt) — Python dependencies (`Flask`, `requests`, `beautifulsoup4`, `feedparser`).

---

## How to Run the Application

If you need to restart or run the application elsewhere:

1. **Activate the Virtual Environment**:

   ```bash
   source venv/bin/activate
   ```

2. **Install Dependencies** (if needed):

   ```bash
   pip install -r requirements.txt
   ```

3. **Launch the Flask Server**:

   ```bash
   python app.py
   ```

4. **Access the Dashboard**:
   Open [http://127.0.0.1:5001](http://127.0.0.1:5001) in your browser.
