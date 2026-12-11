# HealthTrack

**CP317B Software Engineering — Group 4**

HealthTrack is a web-based health-monitoring application that helps users record, review, and understand health measurements in one place. It brings recent readings, measurement history, validation alerts, and historical trends together in a single interface.

## Live application

- **Website:** https://cp317b-project-group-4.onrender.com/
- **Backend API:** https://healthtrack-ts18.onrender.com/
- **Interactive API documentation:** https://healthtrack-ts18.onrender.com/docs

The backend is hosted on Render's free service and may take a short time to start after a period of inactivity.

## What HealthTrack does

HealthTrack is designed around a simple user workflow:

1. **Record** — Add health measurements manually or import readings through supported device-sync options.
2. **Review** — View the latest readings in the Daily Summary and review readings that have been flagged.
3. **Understand** — Browse measurement history, compare values over time, and read plain-language insights.

### Main features

- **Accounts and sign-in:** Create an account and sign in with an email address or username.
- **Daily Summary:** See the latest available measurements in one dashboard and choose which metrics to display.
- **Manual entry:** Add a measurement with its value, unit, date, and time.
- **Device synchronization:** Use the sample sync workflow and connect supported provider accounts when the required provider credentials are configured on the server.
- **Measurement validation:** Impossible values and incorrect units are rejected. Possible readings outside configured normal ranges can be saved after confirmation and are flagged for review.
- **Measurement History:** Review previous readings, filter by measurement type, and show flagged readings.
- **Historical Trends:** Select metrics and preset or custom date ranges to view changes in charts. Metrics with matching units can share a chart; metrics with different units are shown separately.
- **Insights:** View plain-language summaries of measurement patterns.
- **Profile:** Add or update profile details used by some personalized insights.
- **Export:** Save the Daily Summary as an image for future reference.

> **Health information notice:** Validation ranges are intended to catch possible typing errors or device issues. They are not a diagnosis and do not replace advice from a qualified healthcare professional. Users should discuss concerning readings with an appropriate healthcare professional.

## Technology

| Area | Technology |
|---|---|
| Frontend | React, Vite, JavaScript, HTML, CSS |
| Backend | Python, FastAPI |
| Database | SQLite with SQLAlchemy |
| Data validation | Pydantic schemas and HealthTrack measurement rules |
| API | REST API with OpenAPI / Swagger documentation |
| Testing | pytest, Vitest, React Testing Library |
| Hosting | Render |

## Repository layout

The completed application structure is available on the `Sprint2` branch:

```text
.
├── Backend/
│   ├── main.py                 # FastAPI app and API routes
│   ├── database.py             # SQLite connection and sessions
│   ├── models.py               # SQLAlchemy database models
│   ├── schemas.py              # API request and response schemas
│   ├── validation.py           # Measurement validation and flagging
│   ├── insights.py             # Health insight calculations
│   ├── devices.py              # Device OAuth and token helpers
│   ├── providers/              # Withings, Polar, and Google Health providers
│   └── tests/                  # Backend automated tests
├── frontend/
│   ├── src/
│   │   ├── pages/              # Sign-in, summary, history, trends, profile, etc.
│   │   ├── components/         # Reusable UI components
│   │   ├── hooks/              # Shared React hooks
│   │   └── lib/                # API, charts, validation, translations, helpers
│   ├── scripts/                # Frontend test helpers
│   ├── package.json
│   └── vite.config.js
├── docs/                       # Project and milestone documentation
└── README.md
```

## Branch guide

This repository contains separate milestone and development branches:

- **`main`:** Repository landing page and project documentation.
- **`Sprint1`:** Earlier project milestone and first application implementation.
- **`Sprint2`:** Expanded application implementation, including the React frontend, FastAPI backend, validation, insights, device-provider support, and tests.
- **`docs/laharl-requirements`:** Requirements and milestone-planning material.
- **`laharl-milestone02`:** Milestone-planning material.

The branch histories have diverged. The current application code and the deployed application described above are documented on `Sprint2`; this README is on `main`. Check the branch selector before looking for application source files.

## Run the application locally

To run the current application, first clone the repository and switch to the application branch:

```bash
git clone https://github.com/krish-prashar/CP317B-Project-Group-4.git
cd CP317B-Project-Group-4
git checkout Sprint2
```

You will need **Python** and **Node.js 20.19+ or 22+**.

### 1. Start the backend

From the repository root:

```bash
cd Backend
python -m venv .venv
```

Activate the virtual environment.

**Windows PowerShell:**

```powershell
.venv\\Scripts\\Activate.ps1
```

**macOS / Linux:**

```bash
source .venv/bin/activate
```

Install the backend dependencies and start the API:

```bash
pip install -r requirements.txt
uvicorn main:app --reload
```

The local backend runs at:

- API: http://127.0.0.1:8000/
- API documentation: http://127.0.0.1:8000/docs

Keep this terminal open while using the local application.

### 2. Start the frontend

Open a second terminal from the repository root:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5500 in your browser.

The frontend uses the deployed backend by default. To use your local backend instead, create a file named `frontend/.env` containing:

```env
VITE_API_URL=http://127.0.0.1:8000
```

Restart the Vite development server after changing environment variables.

## Run tests

### Backend

From the repository root:

```bash
cd Backend
pip install -r requirements-dev.txt
python -m pytest
```

### Frontend

From the repository root:

```bash
cd frontend
npm install
npm test
```

Run the frontend's complete test script with:

```bash
npm run test:all
```

## API overview

The backend exposes the following main API routes. Authenticated routes require a bearer access token.

| Method | Route | Purpose |
|---|---|---|
| GET | `/` | Check API status |
| POST | `/register` | Create an account |
| POST | `/login` | Sign in |
| GET | `/me` | Get the signed-in user's account |
| GET | `/metrics/rules` | Get measurement units and validation ranges |
| GET | `/measurements` | List and filter measurements |
| POST | `/measurements` | Add a measurement |
| GET | `/measurements/latest` | Get the latest reading for each metric |
| POST | `/measurements/sync-device` | Import a batch of sample readings |
| GET / PUT | `/profile` | Read or update profile details |
| GET | `/insights` | Get health insights |
| GET | `/devices` | List supported device connections |
| POST | `/devices/{provider}/sync` | Sync a connected provider |
| DELETE | `/devices/{provider}` | Disconnect a provider |

See the [interactive API documentation](https://healthtrack-ts18.onrender.com/docs) for request formats, response examples, and the complete list of routes.

## Device provider configuration

The backend includes provider modules for **Withings, Polar, and Google Health** (including supported Fitbit / Pixel Watch data through Google's Health API). A provider can only be connected when its developer credentials and redirect URI have been configured in the backend environment.

Provider credentials and application secrets must be stored as environment variables on the hosting service. Do not commit API secrets, passwords, access tokens, or production environment files to GitHub.

The backend supports these configuration variable groups:

- `HEALTHTRACK_SECRET_KEY` — production signing and token-encryption secret.
- `HEALTHTRACK_API_URL` — public backend URL used to build callback URLs.
- `WITHINGS_CLIENT_ID`, `WITHINGS_CLIENT_SECRET`, `WITHINGS_REDIRECT_URI`.
- `POLAR_CLIENT_ID`, `POLAR_CLIENT_SECRET`, `POLAR_REDIRECT_URI`.
- `GOOGLE_HEALTH_CLIENT_ID`, `GOOGLE_HEALTH_CLIENT_SECRET`, `GOOGLE_HEALTH_REDIRECT_URI`.

## Deployment

The public frontend and backend are hosted separately on Render:

- The frontend is deployed as a **Static Site**.
- The backend is deployed as a **Python web service**.
- The frontend sends API requests to the backend URL listed above.

After deploying frontend changes, verify that the Static Site is connected to the intended branch and that its build and publish settings match the frontend project. After backend changes, verify the Python service deployment and its environment variables.

---

**Course project:** CP317B Software Engineering  
**Team:** Group 4  
**Project:** HealthTrack
