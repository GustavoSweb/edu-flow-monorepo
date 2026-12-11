mock_provider "aws" {
  mock_data "aws_ami" {
    defaults = { id = "ami-0123456789abcdef0" }
  }
}

variables {
  ami_id                  = "ami-0123456789abcdef0"
  operator_ipv4           = "192.0.2.10/32"
  operator_ssh_public_key = "ssh-ed25519 test-only"
}

run "blocks_unverified_coverage" {
  command         = plan
  expect_failures = [aws_instance.backend]
}

run "keeps_the_verified_plan_within_the_intended_topology" {
  command = plan
  variables {
    coverage_confirmed = true
  }

  assert {
    condition     = aws_instance.backend.root_block_device[0].volume_size == 20
    error_message = "O disco precisa permanecer dentro dos 20 GiB planejados."
  }
  assert {
    condition     = aws_instance.backend.associate_public_ip_address == false && aws_eip.backend.domain == "vpc"
    error_message = "O Elastic IP deve ser o único IPv4 público."
  }
}
