# Workout Logger

A lightweight, mobile-first personal training log. Workout Logger records what happened during training and makes that history available to other tools, including JMT Planner.

## MVP

- A compact inbox of the 20 most recent workouts, newest first.
- Import workouts from external activity sources (initially Oura).
- Manually create workouts when an activity was not imported.
- Add optional workout details: pack weight, session RPE, and notes.
- Record an optional daily readiness check-in separately from workouts.
- Record an optional next-day response to a workout.
- Keep source data and user-entered enrichment distinct and safe across re-imports.

The priority is fast, consistent logging—not a complex dashboard.

## Architecture

- Frontend: React, TypeScript, Vite.
- Backend: Python, FastAPI.
- Database: SQLite for the initial single-user deployment; keep persistence behind repository/service boundaries so the database can evolve.
- Shape: a modular monolith, not microservices.
- Deployment: local development first; small hosted deployment later.

Oura is an integration source, not the application's domain model. JMT Planner should consume Workout Logger through its API and must not read its database directly.

## Privacy and data handling

This repository is for application code and documentation only. Do not commit personal workout records, health data, Oura exports, credentials, OAuth tokens, .env files, or other secrets. Review the applicable Oura API terms before persisting or retaining data obtained through its API.

## Project documents

- [Project overview](PROJECT_OVERVIEW.md)
- [Data model](docs/DATA_MODEL.md)
- [API contract](docs/API_CONTRACT.md)
