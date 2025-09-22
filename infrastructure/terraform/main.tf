# BNDY Aurora PostgreSQL Infrastructure - Terraform Version
#
# To Deploy:
# 1. Install Terraform (brew install terraform)
# 2. Run: terraform init
# 3. Run: terraform plan
# 4. Run: terraform apply
# Done!

terraform {
  required_version = ">= 1.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.5"
    }
  }

  # Optional: Store state in S3 (recommended for production)
  # backend "s3" {
  #   bucket = "bndy-terraform-state"
  #   key    = "aurora/terraform.tfstate"
  #   region = "eu-west-2"
  # }
}

provider "aws" {
  region = var.aws_region
}

# Variables
variable "aws_region" {
  description = "AWS region for resources"
  default     = "eu-west-2"
}

variable "environment" {
  description = "Environment name"
  default     = "production"
}

variable "database_name" {
  description = "Name of the database"
  default     = "bndy"
}

variable "master_username" {
  description = "Master username for database"
  default     = "bndyadmin"
}

variable "min_capacity" {
  description = "Minimum Aurora Capacity Units"
  default     = 0.5
}

variable "max_capacity" {
  description = "Maximum Aurora Capacity Units"
  default     = 4
}

# Generate random password
resource "random_password" "db_password" {
  length  = 32
  special = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

# Store password in Secrets Manager
resource "aws_secretsmanager_secret" "db_password" {
  name                    = "bndy-${var.environment}-aurora-password"
  recovery_window_in_days = 7

  tags = {
    Application = "BNDY"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret_version" "db_password" {
  secret_id = aws_secretsmanager_secret.db_password.id
  secret_string = jsonencode({
    username = var.master_username
    password = random_password.db_password.result
  })
}

# VPC Configuration
resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name        = "bndy-${var.environment}-vpc"
    Application = "BNDY"
    Environment = var.environment
  }
}

# Internet Gateway
resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name = "bndy-${var.environment}-igw"
  }
}

# Public Subnets (for App Runner/Lambda)
resource "aws_subnet" "public" {
  count                   = 2
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.${count.index + 1}.0/24"
  availability_zone       = data.aws_availability_zones.available.names[count.index]
  map_public_ip_on_launch = true

  tags = {
    Name = "bndy-${var.environment}-public-${count.index + 1}"
    Type = "Public"
  }
}

# Private Subnets (for Aurora)
resource "aws_subnet" "private" {
  count             = 2
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.${count.index + 11}.0/24"
  availability_zone = data.aws_availability_zones.available.names[count.index]

  tags = {
    Name = "bndy-${var.environment}-private-${count.index + 1}"
    Type = "Private"
  }
}

# Data source for AZs
data "aws_availability_zones" "available" {
  state = "available"
}

# Route Table for Public Subnets
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }

  tags = {
    Name = "bndy-${var.environment}-public-rt"
  }
}

# Associate Route Table with Public Subnets
resource "aws_route_table_association" "public" {
  count          = 2
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

# Security Group for Aurora
resource "aws_security_group" "aurora" {
  name        = "bndy-${var.environment}-aurora-sg"
  description = "Security group for BNDY Aurora database"
  vpc_id      = aws_vpc.main.id

  ingress {
    description = "PostgreSQL from VPC"
    from_port   = 5432
    to_port     = 5432
    protocol    = "tcp"
    cidr_blocks = [aws_vpc.main.cidr_block]
  }

  egress {
    description = "Allow all outbound"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "bndy-${var.environment}-aurora-sg"
    Application = "BNDY"
    Environment = var.environment
  }
}

# DB Subnet Group
resource "aws_db_subnet_group" "aurora" {
  name       = "bndy-${var.environment}-subnet-group"
  subnet_ids = aws_subnet.private[*].id

  tags = {
    Name        = "bndy-${var.environment}-subnet-group"
    Application = "BNDY"
    Environment = var.environment
  }
}

# Aurora Serverless v2 Cluster
resource "aws_rds_cluster" "aurora" {
  cluster_identifier = "bndy-${var.environment}-aurora-cluster"
  engine            = "aurora-postgresql"
  engine_mode       = "provisioned"
  engine_version    = "15.4"
  database_name     = var.database_name
  master_username   = var.master_username
  master_password   = random_password.db_password.result

  db_subnet_group_name   = aws_db_subnet_group.aurora.name
  vpc_security_group_ids = [aws_security_group.aurora.id]

  serverlessv2_scaling_configuration {
    min_capacity = var.min_capacity
    max_capacity = var.max_capacity
  }

  enabled_cloudwatch_logs_exports = ["postgresql"]
  enable_http_endpoint            = true

  backup_retention_period      = 7
  preferred_backup_window      = "03:00-04:00"
  preferred_maintenance_window = "sun:04:00-sun:05:00"

  skip_final_snapshot       = false
  final_snapshot_identifier = "bndy-${var.environment}-final-snapshot-${formatdate("YYYYMMDD-hhmm", timestamp())}"

  tags = {
    Application = "BNDY"
    Environment = var.environment
  }
}

# Aurora Instance
resource "aws_rds_cluster_instance" "aurora" {
  identifier         = "bndy-${var.environment}-aurora-instance-1"
  cluster_identifier = aws_rds_cluster.aurora.id
  instance_class     = "db.serverless"
  engine            = aws_rds_cluster.aurora.engine
  engine_version    = aws_rds_cluster.aurora.engine_version

  tags = {
    Application = "BNDY"
    Environment = var.environment
  }
}

# Store connection details in SSM Parameter Store
resource "aws_ssm_parameter" "db_endpoint" {
  name        = "/bndy/${var.environment}/aurora/endpoint"
  description = "Aurora cluster endpoint"
  type        = "String"
  value       = aws_rds_cluster.aurora.endpoint

  tags = {
    Application = "BNDY"
    Environment = var.environment
  }
}

resource "aws_ssm_parameter" "db_port" {
  name        = "/bndy/${var.environment}/aurora/port"
  description = "Aurora cluster port"
  type        = "String"
  value       = aws_rds_cluster.aurora.port

  tags = {
    Application = "BNDY"
    Environment = var.environment
  }
}

resource "aws_ssm_parameter" "db_name" {
  name        = "/bndy/${var.environment}/aurora/database"
  description = "Database name"
  type        = "String"
  value       = var.database_name

  tags = {
    Application = "BNDY"
    Environment = var.environment
  }
}

resource "aws_ssm_parameter" "db_connection_string" {
  name        = "/bndy/${var.environment}/aurora/connection-string"
  description = "Full connection string for Aurora database"
  type        = "SecureString"
  value       = "postgresql://${var.master_username}:${random_password.db_password.result}@${aws_rds_cluster.aurora.endpoint}:${aws_rds_cluster.aurora.port}/${var.database_name}"

  tags = {
    Application = "BNDY"
    Environment = var.environment
  }
}

# Outputs
output "cluster_endpoint" {
  description = "Aurora Cluster Endpoint"
  value       = aws_rds_cluster.aurora.endpoint
}

output "cluster_port" {
  description = "Aurora Cluster Port"
  value       = aws_rds_cluster.aurora.port
}

output "database_name" {
  description = "Database Name"
  value       = var.database_name
}

output "secret_arn" {
  description = "Secret ARN for database password"
  value       = aws_secretsmanager_secret.db_password.arn
}

output "connection_string_parameter" {
  description = "SSM Parameter containing connection string"
  value       = aws_ssm_parameter.db_connection_string.name
}

output "vpc_id" {
  description = "VPC ID for application deployment"
  value       = aws_vpc.main.id
}

output "public_subnet_ids" {
  description = "Public subnet IDs for App Runner"
  value       = aws_subnet.public[*].id
}

output "private_subnet_ids" {
  description = "Private subnet IDs"
  value       = aws_subnet.private[*].id
}