variable "name_prefix" {
  type        = string
  description = "Resource name prefix, e.g. kx-test"
}
variable "env" {
  type        = string
  description = "Environment id used in the metric namespace (Kiorex/<env>) and the Env dimension; must match KX_ENV on the host"
}
variable "region" {
  type = string
}
variable "tags" {
  type    = map(string)
  default = {}
}
variable "definitions_file" {
  type        = string
  description = "Path to cloudwatch-alarms.json generated from platform/observability/payments/definitions.ts"
}
