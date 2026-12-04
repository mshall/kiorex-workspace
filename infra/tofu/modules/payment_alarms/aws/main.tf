# Kiorly Pay alarms on CloudWatch for an environment without Prometheus (kx-test; founder-approved 4 Dec 2026).
# The alarm set is NOT written here: it comes from platform/observability/payments/generated/cloudwatch-alarms.json, generated from
# definitions.ts (one source with the Prometheus rules; the test checks that it only reads metrics the platform emits).
# The values are published by the host timer kx-pay-metrics (infra/tofu/deploy/pay-metrics/kx-pay-metrics.sh) into namespace Kiorex/<env>, dimension Env.
# The SNS topic has NO subscription on purpose: recipients are a founder decision (add them with alert_emails-style subscriptions later).
locals {
  defs      = jsondecode(file(var.definitions_file))
  namespace = "Kiorex/${var.env}"
  alarms    = { for a in local.defs.alarms : a.name => a }
}

resource "aws_sns_topic" "pay_alerts" {
  name = "${var.name_prefix}-pay-alerts"
  tags = merge(var.tags, { Purpose = "kiorly-pay-alerts" })
}

resource "aws_cloudwatch_metric_alarm" "pay" {
  for_each            = local.alarms
  alarm_name          = "${var.name_prefix}-${each.key}"
  alarm_description   = "${each.value.description} [rule ${each.value.alert}]"
  namespace           = local.namespace
  metric_name         = each.value.metric
  dimensions          = { Env = var.env }
  statistic           = each.value.statistic
  period              = each.value.period
  evaluation_periods  = each.value.evaluationPeriods
  threshold           = each.value.threshold
  comparison_operator = each.value.comparison
  treat_missing_data  = each.value.missing
  alarm_actions       = [aws_sns_topic.pay_alerts.arn]
  ok_actions          = [aws_sns_topic.pay_alerts.arn]
  tags                = merge(var.tags, { Purpose = "kiorly-pay-alerts" })
}

resource "aws_cloudwatch_dashboard" "pay" {
  dashboard_name = "${var.name_prefix}-kiorly-pay"
  dashboard_body = jsonencode({
    widgets = concat(
      [{
        type       = "alarm", x = 0, y = 0, width = 24, height = 4
        properties = { title = "Kiorly Pay alarms (${var.env})", alarms = [for k, _ in local.alarms : aws_cloudwatch_metric_alarm.pay[k].arn] }
      }],
      [for i, m in local.defs.metrics : {
        type       = "metric", x = (i % 3) * 8, y = 4 + floor(i / 3) * 6, width = 8, height = 6
        properties = { title = m.name, region = var.region, view = "timeSeries", stat = "Maximum", period = 60, metrics = [[local.namespace, m.name, "Env", var.env]] }
      }]
    )
  })
}
