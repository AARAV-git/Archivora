
output "vpc_id" {
  value = aws_vpc.main.id
}

output "private_subnet_ids" {
  value = aws_subnet.private[*].id
}

output "app_security_group_id" {
  value = aws_security_group.app.id
}

output "s3_bucket_name" {
  value = aws_s3_bucket.files.bucket
}

output "rds_endpoint" {
  value = aws_db_instance.postgres.endpoint
}

output "redis_endpoint" {
  value = aws_elasticache_replication_group.redis.primary_endpoint_address
}

output "alb_dns_name" {
  value = aws_lb.main.dns_name
}

output "app_url" {
  value = "http://${aws_lb.main.dns_name}"
}

output "cloudfront_domain_name" {
  value = aws_cloudfront_distribution.main.domain_name
}

output "https_app_url" {
  value = "https://${aws_cloudfront_distribution.main.domain_name}"
}

output "ecs_netconf" {
  value = "awsvpcConfiguration={subnets=[${join(",", aws_subnet.private[*].id)}],securityGroups=[${aws_security_group.app.id}],assignPublicIp=DISABLED}"
}

output "ecr_backend_url" {
  value = aws_ecr_repository.repos["archivora-backend"].repository_url
}

output "ecr_frontend_url" {
  value = aws_ecr_repository.repos["archivora-frontend"].repository_url
}
