# HealthTrack

**CP317B Software Engineering — Group 4**

HealthTrack is a web-based health monitoring application that helps clinic and hospital staff record, review, and understand health measurements in one place. It provides a central view of measurements, highlights unusual readings, and displays historical trends.

## Live application

- **Frontend:** https://cp317b-project-group-4.onrender.com/
- **Backend API:** https://healthtrack-ts18.onrender.com/
- **API documentation:** https://healthtrack-ts18.onrender.com/docs

> The backend uses a free hosting instance and may take a short time to wake up after inactivity.

## Main features

- **Staff accounts:** Register and sign in with a work email or work ID and password.
- **Daily Summary:** View the latest health measurements in one dashboard and choose which metrics to display.
- **Manual measurements:** Add a measurement by selecting its type, value, date, and time.
- **Device synchronization:** Use the simulated device-sync workflow to add readings from supported sample devices.
- **Measurement validation:** Impossible values and incorrect units are rejected. Readings outside the configured normal ranges can be saved after confirmation and are flagged for review.
- **Measurement History:** Review past readings, filter by measurement type, and show flagged readings only.
- **Historical Trends:** View one or more metrics over preset or custom date ranges. Metrics with the same unit can share a chart; other units are displayed separately. Charts highlight flagged readings and show summary statistics.
- **Insights:** Review plain-language information about measurement patterns.
- **Profile:** View and update personal profile information.
- **Export:** Save the Daily Summary as an image for future reference.

**Important:** HealthTrack's validation ranges are intended to catch possible typing or device errors. They are not a diagnosis or a substitute for professional medical advice. Unusual readings should be reviewed by an appropriate healthcare professional.

## Technology

- **Frontend:** React, Vite, JavaScript, HTML, and CSS
- **Backend:** Python and FastAPI
- **Database:** SQLite
- **API format:** REST with interactive OpenAPI documentation
- **Hosting:** Render (static frontend and Python web service)

## Repository structure

```text
.
├── Backend/
│   ├── main.py              # FastAPI application and API routes
│   ├── database.py          # Database connection and setup
│   ├── models.py            # Database models
│   ├── schemas.py           # API request/response schemas
│   ├── validation.py        # Measurement validation and flagging
│   ├── insights.py          # Health insights
│   ├── devices.py           # Simulated device support
│   └── tests/               # Backend tests
├── frontend/
│   ├── src/
│   │   ├── pages/           # Sign-in, summary, measurements, history,
│   │   │                    # trends, profile, and other screens
│   │   ├── components/      # Reusable interface components
│   │   ├── hooks/           # Shared React hooks
│   │   └── lib/             # API and helper functions
│   ├── package.json
│   └── vite.config.js
└── docs/                    # Project documentation
```

## Run the project locally

You will need **Python** and **Node.js 20.19+ or 22+**.

### 1. Start the backend

Open a terminal in the project root:

```bash
cd Backend
python -m venv .venv
```

Activate the virtual environment:

**Windows (PowerShell):**
```powershell
.venv\Scripts\Activate.ps1
```

**macOS/Linux:**
```bash
source .venv/bin/activate
```

Install dependencies and start the API:

```bash
pip install -r requirements.txt
uvicorn main:app --reload
```

The backend will be available at:

- API: http://127.0.0.1:8000
- API documentation: http://127.0.0.1:8000/docs

Keep this terminal open while using the local application.

### 2. Start the frontend

Open a **second terminal** from the project root:

```bash
cd frontend
npm install
npm run dev
```

Open the local frontend at http://localhost:5500.

The frontend uses the deployed API only if `VITE_API_URL` is configured for that address. For local development, set `VITE_API_URL` in `frontend/.env` to the local backend URL if needed:

```env
VITE_API_URL=http://127.0.0.1:8000
```

Restart the Vite development server after changing environment variables.

## Run tests

### Backend tests

From the project root:

```bash
cd Backend
pip install -r requirements-dev.txt
python -m pytest
```

### Frontend tests

From the project root:

```bash
cd frontend
npm install
npm test
```

To run the frontend's full test script:

```bash
npm run test:all
```

## Sprint 2 notes

### Staff registration and sign-in

- The system is intended for clinic and hospital staff, not public self-registration.
- Staff can sign in using their work email or work ID.
- Registration requires a work email, a unique work ID, and a password.
- Work IDs are 3–32 letters, digits, or dashes and are case-insensitive.
- An optional `HEALTHTRACK_ALLOWED_EMAIL_DOMAINS` setting can restrict registration to approved email domains. For local testing, leaving it unset allows any domain.

### Measurement validation and flags

- Validation rules are maintained in `Backend/validation.py`.
- Impossible values and incorrect units are rejected and are not saved.
- Values outside the configured normal range may be saved after user confirmation and are marked as flagged.
- Flagged readings can be reviewed in the Daily Summary, History, and Trends screens.
- The API endpoint `GET /metrics/rules` provides the frontend with the configured ranges.

### Historical trends

- Users can choose multiple metrics and a preset or custom date range.
- Metrics with matching units can appear together on one chart.
- Metrics with different units appear on separate charts using the same selected date range.
- Charts identify flagged readings and show statistics such as latest, minimum, maximum, average, and number of flagged readings.

## Project documentation

See the `docs/` directory for additional project and milestone documentation.
