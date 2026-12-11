variable "region" {
  type        = string
  default     = "us-east-1"
  description = "Região AWS em que a cobertura foi confirmada."
}

variable "ami_id" {
  type        = string
  description = "ID da AMI oficial Ubuntu 24.04 amd64 elegível na região selecionada."
}

variable "instance_type" {
  type        = string
  default     = "t3.micro"
  description = "Instância x86 com cobertura comprovada na conta."
  validation {
    condition     = contains(["t3.micro", "t3.small"], var.instance_type)
    error_message = "Selecione t3.micro ou t3.small conforme a cobertura confirmada."
  }
}

variable "operator_ipv4" {
  type        = string
  description = "IPv4 público do operador em CIDR /32."
  validation {
    condition     = can(cidrnetmask(var.operator_ipv4)) && endswith(var.operator_ipv4, "/32")
    error_message = "Informe exatamente um IPv4 de origem em formato /32."
  }
}

variable "operator_ssh_public_key" {
  type        = string
  description = "Chave pública do operador para o usuário ubuntu."
}

variable "coverage_confirmed" {
  type        = bool
  default     = false
  description = "Confirmação da cobertura da EC2, do EBS e do tráfego no período pretendido."
}
