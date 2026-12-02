# Dynamic QR Code Generator

## Overview

The Dynamic QR Code Generator allows authenticated users (both Customers and the Super Admin) to mint a specified quantity (`1–100`) of unique, permanent dynamic QR codes in a single operation, place all generated codes into a verified print template, preview individual placements, and export the entire batch together for production printing.

## Core Invariants Preserved

1. **Permanent Platform URLs**: Every generated QR code encodes only its permanent `/q/[code]` resolver URL (`8`-character cryptographically random public code), never a raw destination URL.
2. **Unified Generation & Rendering Engine**: All three supported categories (`google_review`, `social_media`, `custom_url`) share the same transaction generator, QR encoder, template composer, and PDF/ZIP export pipeline.
3. **First-Save Destination Locking**:
   - When generated without an initial destination URL, each code starts in `unconfigured` status with a unique, salted `scrypt`-hashed one-time activation credential.
   - When generated with a validated HTTPS initial destination URL, the code is locked as `active` at creation; subsequent edits remain restricted to the Super Admin (or approved via Destination Change Requests).
4. **Owner Isolation**: Customers can only view, update template placements for, and export batches they own. Activation secrets are returned once upon creation and omitted from database reads and CSV exports.

## User Workflow (`/dashboard/generator`)

1. **Configure Generation**:
   - Enter a campaign or set name, select a QR category (`google_review`, `social_media`, or `custom_url`), enter a quantity (`1–100`), choose an initial print template, and optionally specify a business label or initial HTTPS destination URL.
2. **Mint Unique Codes**:
   - The backend generates the requested number of unique public codes inside an atomic database transaction (`qr_batches`, `qr_codes`, and `activation_credentials`).
3. **Template Placement & Live Preview**:
   - Users can switch the print template applied to all codes in the batch (`PATCH /api/batches/:id/template`) and click any generated code row to inspect its live millimeter-accurate SVG print preview.
4. **Combined Export**:
   - **Combined A4 Print Sheet PDF** (`/api/batches/:id/export-a4.pdf`): Places all generated codes onto multi-up A4 grid pages using the selected template dimensions and 4-module quiet zones.
   - **Complete Print Package ZIP** (`/api/batches/:id/export.zip`): Bundles individual single-card template PDFs (`pdf/<CODE>.pdf`), vector QR SVGs (`svg/<CODE>.svg`), the combined A4 sheet PDF, and a secret-free inventory CSV.
   - **Printable Activation Insert Sheet PDF** (`/api/batches/insert-sheet.pdf`): Generates an A4 2×4 cut-sheet pairing each newly minted unconfigured QR code with its one-time activation secret.

## API Endpoints

- `GET /api/batches` — List batches owned by the authenticated user (or all batches for Super Admin).
- `POST /api/batches/generate` — Generate `quantity` (`1–100`) unique dynamic QR codes into a new batch.
- `GET /api/batches/:id` — Retrieve batch metadata and generated QR items (owner/admin enforced).
- `PATCH /api/batches/:id/template` — Apply a compatible published print template across all codes in the batch.
- `GET /api/batches/:id/export-a4.pdf` — Export all generated codes together on multi-up A4 template sheets.
- `GET /api/batches/:id/export.zip` — Export all individual template PDFs, vector SVGs, A4 sheet, and inventory CSV together.
- `GET /api/batches/:id/inventory.csv` — Export batch inventory CSV (without activation secrets).
- `POST /api/batches/insert-sheet.pdf` — Generate an on-demand A4 activation insert cut-sheet for owned QR codes.
