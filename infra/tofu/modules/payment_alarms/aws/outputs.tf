output "topic_arn" { value = aws_sns_topic.pay_alerts.arn }
output "alarm_names" { value = sort([for a in aws_cloudwatch_metric_alarm.pay : a.alarm_name]) }
output "dashboard_name" { value = aws_cloudwatch_dashboard.pay.dashboard_name }
