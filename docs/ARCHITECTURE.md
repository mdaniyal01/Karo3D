# Karo3D Architecture (proposed decisions)

Status: proposed. Items marked **verify** need a check before commercial launch.

## Stack
| Layer | Choice | Why |
|---|---|---|
| Web app | Next.js (App Router), React, TypeScript, Tailwind | One codebase for pages, API routes and server actions. |
| 3D viewing | Three.js + React Three Fiber | Preview, orbit/zoom, lazy loaded per page. |
| CAD kernel | OpenCascade (OCCT) via opencascade.js, in a Web Worker | Real B-rep: booleans, fillet, chamfer, extrude, revolve, loft, STEP import/export. Three.js alone is a mesh renderer, not a CAD kernel. |
| Database | PostgreSQL | Orders, quotations, payments, earnings and follows are relational and need transactions. MongoDB is a weaker fit for money and order tracking. |
| ORM | Drizzle or Prisma (decide at Phase 2) | Typed schema and migrations. |
| File storage | S3-compatible object storage (Cloudflare R2 or similar) | Originals, previews, exports. Never in the DB. Private by default, signed URLs. |
| Background jobs | Worker process with a queue | Mesh validation, STEP to GLB conversion, thumbnails. |
| Auth | Auth.js or Better Auth (decide at Phase 2) | Email and Google sign-in, role-based access. |
| Payments | Decide at Phase 7 | Stripe is not available in Pakistan. Likely bank transfer, JazzCash/Easypaisa, COD, with a gateway later. |

## CAD engine options
- **OpenCascade.js**: recommended base. OCCT is LGPL 2.1 with an exception; opencascade.js is also LGPL. Commercial use is allowed, but we must comply with LGPL (keep the library replaceable, ship notices). **verify** with the exact versions at integration time.
- **Chili3D**: useful as a reference for how a browser CAD app on OCCT is structured. It is AGPL-3.0 **verify**, which would force our code open if we embed it, so do not copy it into the product.
- **Bitbybit**: OCCT-based, scripting-oriented. Licence terms for commercial embedding **verify**.
- Decision: build our editor on opencascade.js directly, so we own the UI and data model.

## Core data rules
- One `models` record per model, whether created in the editor or uploaded. Owner, visibility, download permission, print permission and licence are columns on it.
- `model_files` holds original upload, editable project, exports and generated GLB previews as separate rows. Originals are never overwritten.
- An editable project (feature history) is different from a printable mesh (STL/3MF). Both are stored, linked to a version.
- A GLB preview is not evidence that a model is printable. Printability is a separate check result with its own status.

## Order flow
Custom request or print order → admin review → quotation → customer approval → payment → print job → quality check → dispatch → delivered. Every transition is stored with who did it and when.

## Folder layout
```
src/app          routes
src/components   ui/, layout/, later viewer/, editor/
src/config       navigation and constants
src/server       (Phase 2) db, auth, storage, services
docs             architecture, roadmap, dev log
```
