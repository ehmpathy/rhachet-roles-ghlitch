# a stand-in terraform root whose pin is split across two files.
#
# .what = a floor here (`>= 1.7`), an upper bound in main.tf (`< 1.9`)
# .why  = terraform requires every `required_version` of a root to hold; the verb must read
#         each file, so a host that one file admits and the other refuses still belays
terraform {
  required_version = ">= 1.7"
}
