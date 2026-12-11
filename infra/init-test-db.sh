#!/bin/sh
# Sourced by the official MySQL image on first initialization of the local volume.
docker_process_sql <<'SQL'
CREATE DATABASE IF NOT EXISTS oficina_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
GRANT ALL PRIVILEGES ON oficina_test.* TO 'oficina'@'%';
SQL
