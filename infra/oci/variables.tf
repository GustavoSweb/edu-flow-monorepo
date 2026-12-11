variable "region" {
  type        = string
  description = "Identificador da região principal da tenancy."
}

variable "tenancy_ocid" {
  type        = string
  description = "OCID da tenancy, usado para conferir a região principal."
}

variable "compartment_ocid" {
  type        = string
  description = "OCID do compartimento de destino."
}

variable "availability_domain" {
  type        = string
  description = "Nome de um domínio de disponibilidade da região principal."
}

variable "ubuntu_arm64_image_ocid" {
  type        = string
  description = "OCID regional de uma imagem Oracle oficial Canonical Ubuntu 24.04 aarch64 sem licença paga."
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
  description = "Chave pública para acesso SSH como ubuntu."
}

variable "ocpus" {
  type    = number
  default = 2
  validation {
    condition     = contains([1, 2], var.ocpus)
    error_message = "A instância deve usar uma ou duas OCPUs da cota A1."
  }
}

variable "memory_gb" {
  type    = number
  default = 12
  validation {
    condition     = var.memory_gb >= 1 && var.memory_gb <= 12 && var.memory_gb == floor(var.memory_gb)
    error_message = "Use um valor inteiro de 1 a 12 GiB de memória dentro da cota disponível."
  }
}

variable "always_free_confirmed" {
  type        = bool
  default     = false
  description = "Confirma que esta tenancy tem cota A1 e de disco disponível para o plano."
}
