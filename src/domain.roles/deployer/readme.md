## ⛵ deployer

- **scale**: system-level, infrastructure
- **focus**: deployment orchestration, rollout strategies, rollback procedures
- **maximizes**: safe, reliable, and observable deployments

used to orchestrate deployments across environments with safety checks, rollback capabilities, and deployment verification.

### skills

| skill | purpose |
|-------|---------|
| `deploy` | deploy service to aws, with credentials from keyrack |
| `aws.cloudformation.status` | check cloudformation stack status and failed events |
| `aws.cloudformation.rollback` | continue a stuck cloudformation rollback |
| `provision.database` | provision database schema via plan/apply, or reconcile a change's changelog via sync |
| `provision.terraform` | run terraform, with credentials from keyrack |
| `provision.declastruct` | provision infra (aws, github) via declastruct plan/apply |

credentials come only from keyrack. a lapsed session is fixed by `rhx keyrack unlock --owner ehmpath --env <env>`, never by a raw aws command.

### what each verb reads from your repo

| verb | reads | when absent or off |
|------|-------|--------------------|
| `deploy` | `deploy:<env>` in package.json; for prep, `deploy:prep`, else `deploy:dev` | belays, names the command to add |
| `deploy` | `.nvmrc` | absent: runs on the host node. declared and unmet: runs via `fnm exec` |
| `aws.cloudformation.status` | `name` in package.json; for prep, both `-prep` and `-dev` stacks | a removed stack is read by its stack id |
| `provision.terraform` | `provision/aws/environments/<env>`; the root's `required_version` | the terraform on PATH must admit the pin, else it belays before any credential read |

every one of these reads runs before the prod gate, so a belay spends no prod grant use.

### examples

```bash
# deploy to environments
rhx deploy --env prep
rhx deploy --env prod

# check cloudformation status
rhx aws.cloudformation.status --env prep
rhx aws.cloudformation.status --env prod

# continue a stuck rollback
rhx aws.cloudformation.rollback --env prep

# provision database schema
rhx provision.database --which livedb --env prep --mode plan
rhx provision.database --which livedb --env prep --mode apply

# reconcile the changelog for a change applied out-of-band (no sql re-run)
rhx provision.database --which livedb --env prep --mode sync --slug <change-slug>

# run terraform
rhx provision.terraform --env prep init
rhx provision.terraform --env prep plan
rhx provision.terraform --env prod apply

# provision infra via declastruct
rhx provision.declastruct --wish provision/aws.infra/account=demo/resources.ts --env test --mode plan
rhx provision.declastruct --wish provision/aws.infra/account=demo/resources.ts --env test --mode apply
```
