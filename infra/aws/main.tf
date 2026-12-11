terraform {
  required_version = ">= 1.9, < 2.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { Project = "EduFlow", ManagedBy = "Terraform" }
  }
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]

  filter {
    name   = "image-id"
    values = [var.ami_id]
  }
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
  filter {
    name   = "free-tier-eligible"
    values = ["true"]
  }
}

resource "aws_vpc" "backend" {
  cidr_block           = "10.80.0.0/24"
  enable_dns_support   = true
  enable_dns_hostnames = true
}

resource "aws_internet_gateway" "backend" {
  vpc_id = aws_vpc.backend.id
}

resource "aws_subnet" "backend" {
  vpc_id                  = aws_vpc.backend.id
  cidr_block              = "10.80.0.0/27"
  map_public_ip_on_launch = false
}

resource "aws_route_table" "backend" {
  vpc_id = aws_vpc.backend.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.backend.id
  }
}

resource "aws_route_table_association" "backend" {
  subnet_id      = aws_subnet.backend.id
  route_table_id = aws_route_table.backend.id
}

resource "aws_security_group" "backend" {
  name        = "eduflow-backend"
  description = "EduFlow HTTPS and restricted SSH"
  vpc_id      = aws_vpc.backend.id
}

resource "aws_vpc_security_group_ingress_rule" "web" {
  for_each          = toset(["80", "443"])
  security_group_id = aws_security_group.backend.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = tonumber(each.value)
  to_port           = tonumber(each.value)
}

resource "aws_vpc_security_group_ingress_rule" "ssh" {
  security_group_id = aws_security_group.backend.id
  cidr_ipv4         = var.operator_ipv4
  ip_protocol       = "tcp"
  from_port         = 22
  to_port           = 22
}

resource "aws_vpc_security_group_egress_rule" "outbound" {
  security_group_id = aws_security_group.backend.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}

resource "aws_key_pair" "backend" {
  key_name   = "eduflow-backend"
  public_key = var.operator_ssh_public_key
}

resource "aws_instance" "backend" {
  ami                         = data.aws_ami.ubuntu.id
  instance_type               = var.instance_type
  subnet_id                   = aws_subnet.backend.id
  associate_public_ip_address = false
  vpc_security_group_ids      = [aws_security_group.backend.id]
  key_name                    = aws_key_pair.backend.key_name
  user_data                   = file("${path.module}/bootstrap.sh")
  monitoring                  = false

  credit_specification {
    cpu_credits = "standard"
  }

  metadata_options {
    http_tokens = "required"
  }

  root_block_device {
    encrypted             = true
    volume_type           = "gp3"
    volume_size           = 20
    delete_on_termination = true
  }

  lifecycle {
    prevent_destroy = true
    precondition {
      condition     = var.coverage_confirmed
      error_message = "Confirme no console a cobertura da EC2, do EBS e do tráfego antes de planejar a criação."
    }
  }
  tags = { Name = "eduflow-backend" }
}

resource "aws_eip" "backend" {
  domain   = "vpc"
  instance = aws_instance.backend.id

  depends_on = [aws_internet_gateway.backend, aws_route_table_association.backend]
}

output "backend_ipv4" {
  description = "Endereço dos registros DNS da API e do armazenamento."
  value       = aws_eip.backend.public_ip
}
