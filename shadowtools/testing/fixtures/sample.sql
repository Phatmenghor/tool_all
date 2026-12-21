CREATE TABLE customers (id INT PRIMARY KEY, full_name VARCHAR(120) NOT NULL, email VARCHAR(120), balance DECIMAL(12,2));
INSERT INTO customers (id, full_name, email, balance) VALUES (1, 'Sokha Chan', 'sokha@example.com', 1500.50);
SELECT id, full_name, balance FROM customers WHERE balance > 100 ORDER BY id DESC;
