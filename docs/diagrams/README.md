# Rendered Mermaid diagrams

All four diagrams are embedded as Mermaid blocks in the [main README](../../README.md). GitHub renders them natively. These copies were rendered locally with Mermaid in a clean headless Firefox session on 18 December 2026 and visually checked. No external diagram-rendering service received the project.

| Diagram | Source | Rendered SVG | PNG preview |
| --- | --- | --- | --- |
| Architecture | [mmd](architecture.mmd) | [svg](architecture.svg) | [png](architecture.png) |
| Attachment-to-decision sequence | [mmd](attachment-sequence.mmd) | [svg](attachment-sequence.svg) | [png](attachment-sequence.png) |
| Nine-rule verdict flow | [mmd](verdict-flow.mmd) | [svg](verdict-flow.svg) | [png](verdict-flow.png) |
| Logical data model | [mmd](data-model.mmd) | [svg](data-model.svg) | [png](data-model.png) |

The model is logical: decisions/follow-up are nested ticket fields in KVS, not separate SQL tables. Profile versions and entry evidence are preserved. The sequence shows the manual decision path; small cases closed by a configured rule are separately identified by the app.

These illustrations explain the design. They are not application screenshots or proof of an external-client session. Update Mermaid source/README together and re-render the SVG/PNG when the model changes.
