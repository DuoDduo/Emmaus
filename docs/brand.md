# Brand in code

The Emmaus brand ("Walk the Word together.") as it is used in the web app.
The source of truth is the brand handoff package; the theme lives in
[`apps/web/src/styles/globals.css`](../apps/web/src/styles/globals.css).

## Two layers: palette and roles

```mermaid
flowchart LR
    subgraph palette [Palette: brand colours, never edited]
        indigo[Evening Indigo #2B2A4C]
        ember[Ember #E0662F]
        deep[Ember Deep #A8441A]
        linen[Linen #FBF7F0]
        glow[Ember Glow #F08A5B]
    end
    subgraph roles [Roles: what components use]
        text[text]
        action[action]
        accent[accent]
        bg[bg]
    end
    indigo --> text
    deep --> action
    ember --> accent
    linen --> bg
    glow -. dark mode .-> action
```

Components only use **roles** (`bg-action`, `text-text-2`, `border-line`).
To restyle the app, change which palette colour a role points to. Never put a
hex colour in a component.

## Palette (from the brand handoff)

| Name | Light | Dark |
| --- | --- | --- |
| Evening Indigo | `#2B2A4C` | |
| Ember | `#E0662F` | |
| Ember Deep | `#A8441A` | |
| Dusk | `#5E5A6E` | |
| Road Sand | `#E9DCC6` | |
| Linen | `#FBF7F0` | |
| Panel | `#F3ECE0` | |
| Line | `#E2D8C8` | |
| Night | | `#16152A` |
| Night Surface | | `#24233F` |
| Moonlight | | `#F4EEE4` |
| Ember Glow | | `#F08A5B` |
| Danger (brand) | `#E5484D` | |
| Success | `#2E7D4F` | |

## Roles and contrast

Every text pair meets WCAG 2.1 AA (4.5:1 for normal text). Graphics need 3:1.
The ratios below were calculated with the WCAG formula.

| Role | Light | Ratio | Dark | Ratio |
| --- | --- | --- | --- | --- |
| `text` on `bg` | Indigo on Linen | 12.78:1 | Moonlight on Night | 15.49:1 |
| `text-2` on `bg` | Dusk on Linen | 6.22:1 | `#B8B3C8` on Night | 8.78:1 |
| `on-action` on `action` (buttons, LIVE) | White on Ember Deep | 5.99:1 | Night on Ember Glow | 7.23:1 |
| `on-action` on `action-hover` | White on `#8F3914` | 7.6:1 | Night on `#F4A27C` | 8.77:1 |
| `link` on `bg` | Ember Deep on Linen | 5.61:1 | Ember Glow on Night | 7.23:1 |
| `error` on `bg` | `#B42318` on Linen | 6.16:1 | `#FF8A8F` on Night | 7.9:1 |
| `on-error` on `error` | White on `#B42318` | 6.57:1 | Night on `#FF8A8F` | 7.9:1 |
| `success` on `bg` | Success on Linen | 4.72:1 | `#5CC58A` on Night | 8.35:1 |
| `warning` on `bg` | `#8A5A00` on Linen | 5.55:1 | `#F5C26B` on Night | 10.91:1 |
| `accent` (graphics only) | Ember on Linen | 3.22:1 | Ember Glow on Night | 7.23:1 |

### Why some roles differ from the palette

| Brand pairing | Ratio | Problem | What the app uses |
| --- | --- | --- | --- |
| White on Ember | 3.44:1 | Fails for button text under 19px bold | Ember Deep for buttons and LIVE; Ember stays for the logo light and graphics |
| Indigo on Ember (LIVE badge) | 3.97:1 | Fails at 12px | White on Ember Deep (5.99:1) |
| Danger `#E5484D` on Linen | 3.66:1 | Error text hard to read | `#B42318` for error text and danger buttons |
| White on Danger | 3.91:1 | "Leave" button label fails | White on `#B42318` (6.57:1) |
| Ember Deep on Road Sand | 4.43:1 | Just under 4.5:1 | Not used together; chips use Indigo on Sand (10.09:1) |

The palette itself is unchanged; only these pairings are avoided.

## Type

| Style | Font | Size / line height | Tailwind class |
| --- | --- | --- | --- |
| Display | Fraunces 600 | 64 / 68 | `text-display font-display` |
| H1 | Fraunces 600 | 40 / 44 | `text-h1` |
| H2 | Fraunces 600 | 28 / 34 | `text-h2` |
| Scripture | Fraunces 400 | 20 / 32 | `text-scripture font-display` |
| Title | Figtree 600 | 18 / 24 | `text-title` |
| Body | Figtree 400 | 16 / 24 | `text-body` |
| Small | Figtree 400 | 13 / 18 | `text-small` |
| Label | Figtree 600, caps, 0.12em | 12 / 16 | `text-label uppercase` |

## Shape

- Cards: `rounded-card` (18px). Inputs: `rounded-input` (14px). Buttons: `rounded-pill`.
- Spacing on an 8px grid. Borders 1px in `line`. Prefer borders to shadows.

## Logo

The symbol, "The Burning Road", is drawn in code in
[`apps/web/src/components/brand/logo.tsx`](../apps/web/src/components/brand/logo.tsx)
from the handoff's geometry (64 × 64 viewBox, two strokes and an ember light).
Below 32px the strokes thicken so it stays readable. The wordmark is always
lowercase **emmaus**.

The final logo pick is still open. If it changes, only that file needs updating.
