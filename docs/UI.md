# Application UI

The application uses a light, black-and-white visual system with comfortable spacing on phones and laptops. The church logo stays in color; status colors are reserved for feedback.

- Shared color, typography, focus, control, table, and layout styles live in `frontend/app/globals.css`.
- Use `PageHeader` for page titles and actions, `EmptyState` for empty lists, and the shared button classes for primary and secondary actions.
- Desktop navigation uses the sidebar. Below 1024px, the bottom bar provides Home, Check-in, People, and a More dialog containing all permitted pages.
- Keep forms semantic, with visible labels, suitable autocomplete attributes, native validation, and submission feedback. Controls have at least 44px height.
- Use real tables with captions and scoped column headers. Add `data-table-stack` and cell `data-label` values for lists that should become labeled records in narrow containers. Wider reports use a named, keyboard-focusable scroll region.
- Dialogs use native `showModal()`, accessible titles, visible close controls, and progressive light dismissal with a pointer fallback.
- Charts include readable data tables. Keep meaningful text available independently of chart colors.
- Respect reduced motion and forced colors. Keep keyboard focus visible.

These patterns were informed by Modern Web Guidance. Validate changes with TypeScript, ESLint, a production build, and VS Code browser previews at desktop and phone widths.
