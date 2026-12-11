variable "region" {
  type        = string
  description = "Huawei Cloud region id of Cairo, as the founder's console shows it. No default on purpose: unverified until then."
}

variable "release_bucket" {
  type        = string
  description = "Globally unique name for the bucket that holds the published site builds."
}
variable "alert_email" {
  type        = string
  description = "Where alarms are sent. Set at apply time; never committed."
}
