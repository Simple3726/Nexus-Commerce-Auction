#!/usr/bin/env bash
set -euo pipefail

echo "============================================================"
echo "[1/5] Cap nhat he thong Ubuntu & cai cong cu co ban..."
echo "============================================================"
sudo apt-get update -y
sudo apt-get install -y curl wget git ca-certificates gnupg

echo "============================================================"
echo "[2/5] Tao 4GB Swap (tranh OOM khi khoi dong nhieu JVM)..."
echo "============================================================"
if ! sudo swapon --show | grep -q '/swapfile'; then
  sudo fallocate -l 4G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  if ! grep -q '/swapfile' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
  fi
  echo "-> Da tao va kich hoat 4GB Swap."
else
  echo "-> Swap da ton tai, bo qua."
fi
free -h

echo "============================================================"
echo "[3/5] Cai dat K3s Single Node (kem Traefik Ingress)..."
echo "============================================================"
curl -sfL https://get.k3s.io | sh -s - --write-kubeconfig-mode 644

echo "============================================================"
echo "[4/5] Cau hinh ~/.kube/config cho user hien tai ($USER)..."
echo "============================================================"
mkdir -p "$HOME/.kube"
sudo cp /etc/rancher/k3s/k3s.yaml "$HOME/.kube/config"
sudo chown "$(id -u):$(id -g)" "$HOME/.kube/config"
chmod 600 "$HOME/.kube/config"

if ! grep -q "KUBECONFIG=" "$HOME/.bashrc"; then
  echo 'export KUBECONFIG=$HOME/.kube/config' >> "$HOME/.bashrc"
fi
export KUBECONFIG="$HOME/.kube/config"

echo "============================================================"
echo "[5/5] Kiem tra trang thai Node & System Pods..."
echo "============================================================"
kubectl get nodes -o wide
kubectl get pods -A

echo ""
echo "[OK] K3s da san sang! Tiep theo hay dien k8s/02-secret.yaml va chay: kubectl apply -k k8s/"
