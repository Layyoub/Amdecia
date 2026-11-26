# Add a feature

1. Add a standalone page component under `src/app/features/<feature>/`.
2. Register one lazy route in `src/app/app.routes.ts`.
3. Add the route to the matching sidebar group in `src/app/app.ts`.
4. Implement the API behind an interface in `src/app/core/api/` and replace the local mock.
5. Apply a route role guard through `hasRole` when authenticated roles become available.
