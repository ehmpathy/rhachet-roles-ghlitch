# a stand-in terraform root that a case CLONES (a real file, never a symlink into the
# shared fixtures), so the case can strip its read bit and prove an unreadable root halts
# rather than read as "no pin"
terraform {
  required_version = ">= 1.7"
}
