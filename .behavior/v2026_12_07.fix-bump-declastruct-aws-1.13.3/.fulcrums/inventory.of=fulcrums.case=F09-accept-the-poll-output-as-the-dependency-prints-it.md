# F09 — accept the poll output as the dependency prints it

- **fork**: each 5s poll prints a multi-line object dump, so a full wait is hundreds of lines, three gutters deep under `provision.database`. ghlitch could filter the poll lines at the frame, or pass them through
- **taken**: pass them through. a filter at the frame is new ghlitch logic that reads the dependency's output format, so a format change upstream breaks the filter without a signal. the poll lines show that the wait is live, and the result line is the last line of the frame. the vision galleries show the output as it prints
- **rework**: clean — filter or collapse the poll lines in the skill, or ask the dependency to print one line per poll
- **confidence**: 75% — the volume costs an agent tokens, and the upstream owner may fix it more cheaply than a filter here
- **where**: `src/domain.roles/operator/skills/use.vpc.tunnel.sh`
- **verdict**: open
