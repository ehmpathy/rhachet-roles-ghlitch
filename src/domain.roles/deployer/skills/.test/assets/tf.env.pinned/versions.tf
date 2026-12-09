# a stand-in terraform root that pins its terraform, as every consumer root does.
#
# .what = the `required_version` the verb reads before it runs terraform
# .why  = app-marketplace-web#439 and svc-app-usage-events each declare `>= 1.7` here;
#         a host whose PATH terraform does not admit it must be stopped before any state
#         is touched
terraform {
  required_version = ">= 1.7"
}
