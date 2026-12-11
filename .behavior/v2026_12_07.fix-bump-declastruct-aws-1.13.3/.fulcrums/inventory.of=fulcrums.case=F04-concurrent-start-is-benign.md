# F04 — two concurrent opens on a stopped bastion both send a start, and aws answers the second without error

- **fork**: grade the D5 "concurrent open" value as its own sharp cell, or merge it into the `mid-boot` shape
- **taken**: merge. a second caller that reads the box after the first start sees ec2 status `pending`, which declastruct reads as `active` (`asEc2InstanceSessionStatus.ts:20`), so it sends no start and joins the wait. only two callers that both read `stopped` in the same instant send two starts; ec2 answers a `StartInstances` on an instance already mid-start with its current status rather than an error
- **rework**: clean — a new inventory cell and a demo, no contract change
- **confidence**: 85% — the ec2 answer to a start on an instance already mid-start is recalled, not read from the aws docs this round; the race also predates the bump, which changes no start logic
- **where**: `1.vision.experience.dimensions.md` (D5), `1.vision.experience.case=_.md` (D5 verdict)
- **verdict**: open
