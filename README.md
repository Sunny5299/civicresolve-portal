# CivicResolve — Online Complaint Registration Portal

Complete full-stack **React (Vite) + Django REST Framework + PostgreSQL + MongoDB Audit Log** project with automated test suites and a **GitHub Actions CI/CD** workflow.

## Architecture
- **Frontend (`frontend/`)**: React 18 + Vite + Tailwind CSS connected to Django REST APIs (`frontend/src/services/api.js`).
- **Backend (`backend/`)**:
  - **PostgreSQL (SQL)**: Primary relational store for `Users`, `Departments`, `Categories`, `SubCategories`, `Complaints`, `Attachments`, and `TicketLogs`.
  - **MongoDB (NoSQL)**: Immutable audit log mirror (`mongo_audit_logs` collection) for compliance, tamper-evident history, and high-volume event analytics.
- **CI/CD (`.github/workflows/ci-cd.yml`)**: Runs Django SQL/Mongo unit & integration tests + React build checks first; triggers SSH/Docker deployment **only if all tests pass**.

## Quick Start (Local)
```bash
# 1. Start PostgreSQL, MongoDB, Backend, and Frontend via Docker Compose
docker compose up --build

# Or run manually:
# Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py seed_data
python manage.py runserver

# Frontend
cd frontend
npm install
npm run dev
```
