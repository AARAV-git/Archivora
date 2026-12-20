#!/usr/bin/env bash
set -euo pipefail

# Runs Alembic database migrations as a one-off ECS Fargate task inside the private VPC.
# Requires: image-uri.txt, ECS_CLUSTER (default: archivora), MIGRATE_TASK_FAMILY (default: archivora-migrate), NETCONF.
CLUSTER="${ECS_CLUSTER:-archivora}"
TASK_FAMILY="${MIGRATE_TASK_FAMILY:-archivora-migrate}"
IMAGE="$(cat image-uri.txt)"

NEW_TD=$(aws ecs describe-task-definition --task-definition "$TASK_FAMILY" --query taskDefinition | \
  jq --arg i "$IMAGE" 'del(.taskDefinitionArn,.revision,.status,.requiresAttributes,.compatibilities,.registeredAt,.registeredBy) | .containerDefinitions[0].image=$i')

TD_ARN=$(aws ecs register-task-definition --cli-input-json "$NEW_TD" --query taskDefinition.taskDefinitionArn --output text)

TASK_ARN=$(aws ecs run-task \
  --cluster "$CLUSTER" \
  --launch-type FARGATE \
  --task-definition "$TD_ARN" \
  --network-configuration "$NETCONF" \
  --query 'tasks[0].taskArn' \
  --output text)

echo "Started migration task: $TASK_ARN"
aws ecs wait tasks-stopped --cluster "$CLUSTER" --tasks "$TASK_ARN"

EXIT_CODE=$(aws ecs describe-tasks --cluster "$CLUSTER" --tasks "$TASK_ARN" --query 'tasks[0].containers[0].exitCode' --output text)
echo "Migration task exited with code: $EXIT_CODE"
test "$EXIT_CODE" = "0"
