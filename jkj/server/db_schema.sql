-- JKJ AI Tools Marketplace Database Schema

-- Create database
CREATE DATABASE IF NOT EXISTS jkj_db;
USE jkj_db;

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') DEFAULT 'user',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Products table (AI tools inventory)
CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  tagline VARCHAR(200) NOT NULL,
  tag VARCHAR(50) NOT NULL,
  tagline_color VARCHAR(20) DEFAULT 'text-gray-400',
  badge VARCHAR(20),
  badge_color VARCHAR(20),
  discount DECIMAL(5,2) DEFAULT 0,
  old_price DECIMAL(10,2),
  price DECIMAL(10,2) NOT NULL,
  sold_count INT DEFAULT 0,
  stock INT DEFAULT -1, -- -1 means unlimited
  image_url VARCHAR(255),
  description TEXT,
  activation_time VARCHAR(50) DEFAULT 'Sejak pembayaran',
  account_type VARCHAR(50) DEFAULT 'Akun tetap',
  warranty VARCHAR(50) DEFAULT '90 hari',
  features TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Orders table
CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  total_amount DECIMAL(10,2) NOT NULL,
  payment_method ENUM('qris', 'bank_transfer', 'dompet_digital') NOT NULL,
  status ENUM('pending', 'processing', 'completed', 'cancelled') DEFAULT 'pending',
  qr_code_data TEXT,
  qr_code_expired BOOLEAN DEFAULT FALSE,
  transaction_id VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Order items table
CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT DEFAULT 1,
  price DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(id),
  FOREIGN KEY (product_id) REFERENCES products(id)
);

-- Insert default products
INSERT INTO products (name, tagline, tag, price, old_price, discount, sold_count, stock, description, tagline_color, features, account_type, warranty) VALUES
('Akun ChatGPT Plus', 'ChatGPT Plus Account', 'AI Chat', 40.00, 50.00, 20.00, 1200, -1, 'Akun ChatGPT Plus premium dengan akses penuh', 'text-green-400', '• Akses penuh ke ChatGPT-4\n• Batasan pesan tinggi\n• Prioritas durante', 'Akun tetap', '90 hari'),
('Akun Claude Pro', 'Claude Pro Account', 'AI Chat', 25.50, 30.00, 15.00, 890, -1, 'Akun Claude Pro dengan konteks panjang', 'text-blue-400', '• Konteks 100K tokens\n• Kreativitas tinggi\n• Tidak ada cutoff', 'Akun tetap', '90 hari'),
('Akun Midjourney', 'Midjourney Subscription', 'AI Gambar', 45.00, 60.00, 25.00, 2100, -1, 'Akses Midjourney versi terbaru', 'text-orange-400', '• Generate gambar unlimited\n• Variasi gaya banyak\n• High resolution', 'Akses', '90 hari'),
('Akun CapCut Pro', 'CapCut Pro Account', 'AI Video', 36.00, 40.00, 10.00, 670, -1, 'CapCut Pro dengan fitur premium', 'text-red-400', '• Semua filter premium\n• Export tanpa watermark\n• Batasan waktu unlimited', 'Akun tetap', '90 hari');