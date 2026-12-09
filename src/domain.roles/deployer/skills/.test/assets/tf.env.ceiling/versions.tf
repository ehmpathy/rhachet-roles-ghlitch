# a stand-in terraform root whose pin has a CEILING, not only a floor.
#
# .what = a `~> 1.7` pin, which admits 1.7 up to (not incl) 2.0
# .why  = a refusal can sit above the pin as well as below it; the verb's close must name
#         the refusal by what it is (not admitted), never by one direction of it
terraform {
  required_version = "~> 1.7"
}
