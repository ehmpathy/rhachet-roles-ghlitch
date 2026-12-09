# a stand-in terraform root whose pin is outside terraform's grammar.
#
# .what = a `required_version` with an operator terraform does not know
# .why  = the verb cannot judge a pin it cannot read; it must say so rather than guess a verdict
terraform {
  required_version = "approx 1.7"
}
