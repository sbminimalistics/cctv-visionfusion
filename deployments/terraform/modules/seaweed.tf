locals {
  seaweed_dir = coalesce(var.seaweed_host_dir, "/home/${var.ssh_user}/s3")
}

resource "null_resource" "seaweed_remote_setup" {
  connection {
    type        = "ssh"
    user        = var.ssh_user
    host        = var.remote_ubuntu_ip
    private_key = file(var.ssh_key_path)
  }

  provisioner "remote-exec" {
    inline = [
      "mkdir -p ${local.seaweed_dir}/data",
      "mkdir -p ${local.seaweed_dir}/config",
      "chown -R 1000:1000 ${local.seaweed_dir}"
    ]
  }

  provisioner "file" {
    content = templatefile("${path.module}/${var.resources_dir}/seaweed/s3.json.tmpl", {
      downloader_user = var.seaweed_downloader_user
      downloader_pass = var.seaweed_downloader_pass
      cv_user         = var.seaweed_cv_user
      cv_pass         = var.seaweed_cv_pass
      dashboard_user  = var.seaweed_dashboard_user
      dashboard_pass  = var.seaweed_dashboard_pass
      admin_user      = var.seaweed_admin_user
      admin_pass      = var.seaweed_admin_pass
      bucket          = var.seaweed_bucket
    })
    destination = "${local.seaweed_dir}/config/s3.json"
  }

  provisioner "file" {
    content = "${path.module}/${var.resources_dir}/seaweed/lifecycle.xml"
    destination = "${local.seaweed_dir}/config/lifecycle.json"
  }
}

resource "docker_image" "seaweedfs" {
  name         = "chrislusf/seaweedfs:latest"
  keep_locally = true
}

resource "docker_container" "seaweedfs" {
  name    = "seaweedfs"
  image   = docker_image.seaweedfs.image_id
  user    = "1000:1000"
  restart = "always"
  network_mode = "bridge"

  ports {
    internal = 9333
    external = var.seaweed_master_port
  }
  ports {
    internal = 8080
    external = var.seaweed_volume_port
  }
  ports {
    internal = 8333
    external = var.seaweed_api_port
  }

  networks_advanced {
    name = docker_network.cctv_vf_net.name
  }

  command = [
    "server",
    "-dir=/data",
    "-s3",
    "-s3.config=/etc/seaweedfs/s3.json",
    "-s3.allowEmptyFolder=true",
    "--lifecycle-configuration=/conf/lifecycle.xml"
  ]

  volumes {
    host_path      = "${local.seaweed_dir}/config"
    container_path = "/etc/seaweedfs"
  }

  volumes {
    host_path      = "${local.seaweed_dir}/data"
    container_path = "/data"
  }

  depends_on = [null_resource.seaweed_remote_setup]
}

resource "terraform_data" "seaweedfs_bucket" {
  depends_on = [docker_container.seaweedfs]

  triggers_replace = [
    docker_container.seaweedfs.id,
    var.seaweed_bucket
  ]

  provisioner "remote-exec" {
    connection {
      type        = "ssh"
      user        = var.ssh_user
      host        = var.remote_ubuntu_ip
      private_key = file(var.ssh_key_path)
    }

    inline = [
      "echo 'Waiting for SeaweedFS to initialize...'",
      "sleep 5",
      "echo 'Creating bucket: ${var.seaweed_bucket}'",
      "echo 's3.bucket.create -name=${var.seaweed_bucket}' | docker exec -i seaweedfs weed shell",
      "echo 'SeaweedFS bucket created!'"
    ]
  }
}