terraform {
  required_version = ">= 1.9, < 2.0"
  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "~> 7.0"
    }
  }
}

provider "oci" {
  region = var.region
}

data "oci_identity_region_subscriptions" "current" {
  tenancy_id = var.tenancy_ocid
}

locals {
  is_home_region = anytrue([
    for subscription in data.oci_identity_region_subscriptions.current.region_subscriptions :
    subscription.region_name == var.region && subscription.is_home_region
  ])
  tags = { Project = "EduFlow", ManagedBy = "Terraform" }
}

resource "oci_core_vcn" "backend" {
  compartment_id = var.compartment_ocid
  display_name   = "eduflow"
  cidr_blocks    = ["10.81.0.0/24"]
  dns_label      = "eduflow"
  freeform_tags  = local.tags

  lifecycle {
    precondition {
      condition     = var.always_free_confirmed && local.is_home_region
      error_message = "Use a região principal e confirme a cota Always Free disponível da tenancy."
    }
  }
}

resource "oci_core_internet_gateway" "backend" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.backend.id
  enabled        = true
  display_name   = "eduflow-internet"
}

resource "oci_core_route_table" "backend" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.backend.id
  display_name   = "eduflow-public"

  route_rules {
    network_entity_id = oci_core_internet_gateway.backend.id
    destination       = "0.0.0.0/0"
    destination_type  = "CIDR_BLOCK"
  }
}

resource "oci_core_security_list" "backend" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.backend.id
  display_name   = "eduflow-web-ssh"

  egress_security_rules {
    destination = "0.0.0.0/0"
    protocol    = "all"
  }

  ingress_security_rules {
    protocol = "6"
    source   = var.operator_ipv4
    tcp_options {
      min = 22
      max = 22
    }
  }

  dynamic "ingress_security_rules" {
    for_each = toset([80, 443])
    content {
      protocol = "6"
      source   = "0.0.0.0/0"
      tcp_options {
        min = ingress_security_rules.value
        max = ingress_security_rules.value
      }
    }
  }
}

resource "oci_core_subnet" "backend" {
  compartment_id             = var.compartment_ocid
  vcn_id                     = oci_core_vcn.backend.id
  cidr_block                 = "10.81.0.0/27"
  display_name               = "eduflow-public"
  dns_label                  = "backend"
  prohibit_public_ip_on_vnic = false
  route_table_id             = oci_core_route_table.backend.id
  security_list_ids          = [oci_core_security_list.backend.id]
}

resource "oci_core_instance" "backend" {
  compartment_id      = var.compartment_ocid
  availability_domain = var.availability_domain
  display_name        = "eduflow-backend"
  shape               = "VM.Standard.A1.Flex"
  freeform_tags       = local.tags

  shape_config {
    ocpus         = var.ocpus
    memory_in_gbs = var.memory_gb
  }

  source_details {
    source_type             = "image"
    source_id               = var.ubuntu_arm64_image_ocid
    boot_volume_size_in_gbs = 50
    boot_volume_vpus_per_gb = 10
  }

  create_vnic_details {
    subnet_id        = oci_core_subnet.backend.id
    assign_public_ip = true
  }

  instance_options {
    are_legacy_imds_endpoints_disabled = true
  }

  metadata = {
    ssh_authorized_keys = trimspace(var.operator_ssh_public_key)
    user_data           = filebase64("${path.module}/../aws/bootstrap.sh")
  }

  preserve_boot_volume = true
  lifecycle {
    prevent_destroy = true
    precondition {
      condition     = var.always_free_confirmed && local.is_home_region
      error_message = "Confirme a cota de A1 e do disco na região principal antes de criar a instância."
    }
  }
}

output "backend_ipv4" {
  description = "IPv4 público efêmero da VM para os registros DNS da API e do armazenamento."
  value       = oci_core_instance.backend.public_ip
}
