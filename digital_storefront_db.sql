-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Dec 05, 2026 at 08:01 AM
-- Server version: 8.0.41
-- PHP Version: 8.0.30

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `digital_storefront_db`
--

DELIMITER $$
--
-- Procedures
--
DROP PROCEDURE IF EXISTS `sp_GenerateSecureDownloadToken`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_GenerateSecureDownloadToken` (IN `p_order_item_id` INT, IN `p_asset_id` INT)   BEGIN
    DECLARE v_order_status VARCHAR(50);
    DECLARE v_generated_token VARCHAR(255);
    
    -- Check if the parent order is marked as 'Completed'
    SELECT o.status INTO v_order_status
    FROM Orders o
    JOIN Order_Items oi ON o.order_id = oi.order_id
    WHERE oi.order_item_id = p_order_item_id;
    
    IF v_order_status = 'Completed' THEN
        -- Generate a cryptographically random MD5 token string
        SET v_generated_token = MD5(CONCAT(NOW(), RAND(), p_order_item_id, p_asset_id));
        
        -- Insert token record with a 24-hour expiration window
        INSERT INTO Secure_Downloads (order_item_id, asset_id, secure_token, expires_at, download_count)
        VALUES (p_order_item_id, p_asset_id, v_generated_token, DATE_ADD(NOW(), INTERVAL 24 HOUR), 0);
        
        -- Output generated token
        SELECT v_generated_token AS secure_access_token, 'Token Created Successfully (Valid for 24 Hours)' AS message;
    ELSE
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Security Violation: Cannot generate download token for an incomplete order.';
    END IF;
END$$

DELIMITER ;

-- --------------------------------------------------------

--
-- Table structure for table `customers`
--

DROP TABLE IF EXISTS `customers`;
CREATE TABLE `customers` (
  `customer_id` int NOT NULL,
  `email` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `customers`
--

INSERT INTO `customers` (`customer_id`, `email`, `created_at`) VALUES
(1, 'shariq@hitms.edu.pk', '2026-12-05 06:58:37'),
(2, 'sami@hitms.edu.pk', '2026-12-05 06:58:37'),
(3, 'neha@hitms.edu.pk', '2026-12-05 06:58:37');

-- --------------------------------------------------------

--
-- Stand-in structure for view `customer_portal_view`
-- (See below for the actual view)
--
DROP VIEW IF EXISTS `customer_portal_view`;
CREATE TABLE `customer_portal_view` (
`customer_id` int
,`download_count` int
,`email` varchar(255)
,`expires_at` datetime
,`order_id` int
,`order_status` enum('Pending','Completed','Cancelled')
,`product_name` varchar(255)
,`secure_token` varchar(255)
,`version` varchar(50)
);

-- --------------------------------------------------------

--
-- Table structure for table `digital_assets`
--

DROP TABLE IF EXISTS `digital_assets`;
CREATE TABLE `digital_assets` (
  `asset_id` int NOT NULL,
  `product_id` int NOT NULL,
  `storage_url` varchar(500) NOT NULL,
  `version` varchar(50) NOT NULL DEFAULT 'v1.0'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `digital_assets`
--

INSERT INTO `digital_assets` (`asset_id`, `product_id`, `storage_url`, `version`) VALUES
(1, 1, '/storage/assets/react_admin_v1.zip', 'v1.0'),
(2, 1, '/storage/assets/react_admin_docs.pdf', 'v1.0'),
(3, 2, '/storage/assets/flutter_ui_kit_v2.zip', 'v2.1'),
(4, 3, '/storage/assets/bootstrap_landing_v1.zip', 'v1.0');

-- --------------------------------------------------------

--
-- Table structure for table `orders`
--

DROP TABLE IF EXISTS `orders`;
CREATE TABLE `orders` (
  `order_id` int NOT NULL,
  `customer_id` int NOT NULL,
  `payment_processor_id` varchar(100) NOT NULL,
  `total_amount` decimal(10,2) DEFAULT '0.00',
  `status` enum('Pending','Completed','Cancelled') DEFAULT 'Pending',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ;

--
-- Dumping data for table `orders`
--

INSERT INTO `orders` (`order_id`, `customer_id`, `payment_processor_id`, `total_amount`, `status`, `created_at`) VALUES
(1, 1, 'TXN_STRIPE_98765', 79.98, 'Completed', '2026-12-05 06:58:37'),
(2, 2, 'TXN_PAYPAL_43210', 0.00, 'Pending', '2026-12-05 06:58:37');

-- --------------------------------------------------------

--
-- Table structure for table `order_items`
--

DROP TABLE IF EXISTS `order_items`;
CREATE TABLE `order_items` (
  `order_item_id` int NOT NULL,
  `order_id` int NOT NULL,
  `product_id` int NOT NULL,
  `price_at_purchase` decimal(10,2) NOT NULL
) ;

--
-- Dumping data for table `order_items`
--

INSERT INTO `order_items` (`order_item_id`, `order_id`, `product_id`, `price_at_purchase`) VALUES
(1, 1, 1, 49.99),
(2, 1, 2, 29.99);

--
-- Triggers `order_items`
--
DROP TRIGGER IF EXISTS `trg_UpdateOrderTotal`;
DELIMITER $$
CREATE TRIGGER `trg_UpdateOrderTotal` AFTER INSERT ON `order_items` FOR EACH ROW BEGIN
    UPDATE Orders
    SET total_amount = (
        SELECT IFNULL(SUM(price_at_purchase), 0.00)
        FROM Order_Items
        WHERE order_id = NEW.order_id
    )
    WHERE order_id = NEW.order_id;
END
$$
DELIMITER ;

-- --------------------------------------------------------

--
-- Table structure for table `products`
--

DROP TABLE IF EXISTS `products`;
CREATE TABLE `products` (
  `product_id` int NOT NULL,
  `title` varchar(255) NOT NULL,
  `framework` varchar(100) NOT NULL,
  `base_price` decimal(10,2) NOT NULL
) ;

--
-- Dumping data for table `products`
--

INSERT INTO `products` (`product_id`, `title`, `framework`, `base_price`) VALUES
(1, 'E-Commerce Admin Dashboard', 'React / Tailwind', 99.99),
(2, 'Fintech Mobile App UI Kit', 'Flutter', 29.99),
(3, 'SAAS Landing Page Template', 'Bootstrap 5', 19.99);

-- --------------------------------------------------------

--
-- Stand-in structure for view `revenue_analytics_view`
-- (See below for the actual view)
--
DROP VIEW IF EXISTS `revenue_analytics_view`;
CREATE TABLE `revenue_analytics_view` (
`framework` varchar(100)
,`total_revenue` decimal(32,2)
,`total_units_sold` bigint
);

-- --------------------------------------------------------

--
-- Table structure for table `secure_downloads`
--

DROP TABLE IF EXISTS `secure_downloads`;
CREATE TABLE `secure_downloads` (
  `download_id` int NOT NULL,
  `order_item_id` int NOT NULL,
  `asset_id` int NOT NULL,
  `secure_token` varchar(255) NOT NULL,
  `expires_at` datetime NOT NULL,
  `download_count` int DEFAULT '0'
) ;

--
-- Dumping data for table `secure_downloads`
--

INSERT INTO `secure_downloads` (`download_id`, `order_item_id`, `asset_id`, `secure_token`, `expires_at`, `download_count`) VALUES
(1, 1, 1, 'e654315d0eb0eae8e9d3390b004d9216', '2026-12-06 12:00:21', 0);

-- --------------------------------------------------------

--
-- Structure for view `customer_portal_view`
--
DROP TABLE IF EXISTS `customer_portal_view`;

DROP VIEW IF EXISTS `customer_portal_view`;
CREATE ALGORITHM=UNDEFINED DEFINER=`root`@`localhost` SQL SECURITY DEFINER VIEW `customer_portal_view`  AS SELECT `c`.`customer_id` AS `customer_id`, `c`.`email` AS `email`, `o`.`order_id` AS `order_id`, `o`.`status` AS `order_status`, `p`.`title` AS `product_name`, `da`.`version` AS `version`, `sd`.`secure_token` AS `secure_token`, `sd`.`expires_at` AS `expires_at`, `sd`.`download_count` AS `download_count` FROM (((((`customers` `c` join `orders` `o` on((`c`.`customer_id` = `o`.`customer_id`))) join `order_items` `oi` on((`o`.`order_id` = `oi`.`order_id`))) join `products` `p` on((`oi`.`product_id` = `p`.`product_id`))) join `digital_assets` `da` on((`p`.`product_id` = `da`.`product_id`))) left join `secure_downloads` `sd` on(((`oi`.`order_item_id` = `sd`.`order_item_id`) and (`da`.`asset_id` = `sd`.`asset_id`)))) ;

-- --------------------------------------------------------

--
-- Structure for view `revenue_analytics_view`
--
DROP TABLE IF EXISTS `revenue_analytics_view`;

DROP VIEW IF EXISTS `revenue_analytics_view`;
CREATE ALGORITHM=UNDEFINED DEFINER=`root`@`localhost` SQL SECURITY DEFINER VIEW `revenue_analytics_view`  AS SELECT `p`.`framework` AS `framework`, count(distinct `oi`.`order_item_id`) AS `total_units_sold`, sum(`oi`.`price_at_purchase`) AS `total_revenue` FROM ((`products` `p` join `order_items` `oi` on((`p`.`product_id` = `oi`.`product_id`))) join `orders` `o` on((`oi`.`order_id` = `o`.`order_id`))) WHERE (`o`.`status` = 'Completed') GROUP BY `p`.`framework` ;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `customers`
--
ALTER TABLE `customers`
  ADD PRIMARY KEY (`customer_id`),
  ADD UNIQUE KEY `email` (`email`);

--
-- Indexes for table `digital_assets`
--
ALTER TABLE `digital_assets`
  ADD PRIMARY KEY (`asset_id`),
  ADD KEY `product_id` (`product_id`);

--
-- Indexes for table `orders`
--
ALTER TABLE `orders`
  ADD PRIMARY KEY (`order_id`),
  ADD KEY `customer_id` (`customer_id`);

--
-- Indexes for table `order_items`
--
ALTER TABLE `order_items`
  ADD PRIMARY KEY (`order_item_id`),
  ADD KEY `order_id` (`order_id`),
  ADD KEY `product_id` (`product_id`);

--
-- Indexes for table `products`
--
ALTER TABLE `products`
  ADD PRIMARY KEY (`product_id`);

--
-- Indexes for table `secure_downloads`
--
ALTER TABLE `secure_downloads`
  ADD PRIMARY KEY (`download_id`),
  ADD UNIQUE KEY `secure_token` (`secure_token`),
  ADD KEY `order_item_id` (`order_item_id`),
  ADD KEY `asset_id` (`asset_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `customers`
--
ALTER TABLE `customers`
  MODIFY `customer_id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `digital_assets`
--
ALTER TABLE `digital_assets`
  MODIFY `asset_id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `orders`
--
ALTER TABLE `orders`
  MODIFY `order_id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `order_items`
--
ALTER TABLE `order_items`
  MODIFY `order_item_id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `products`
--
ALTER TABLE `products`
  MODIFY `product_id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `secure_downloads`
--
ALTER TABLE `secure_downloads`
  MODIFY `download_id` int NOT NULL AUTO_INCREMENT;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `digital_assets`
--
ALTER TABLE `digital_assets`
  ADD CONSTRAINT `digital_assets_ibfk_1` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE CASCADE;

--
-- Constraints for table `orders`
--
ALTER TABLE `orders`
  ADD CONSTRAINT `orders_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`customer_id`) ON DELETE RESTRICT;

--
-- Constraints for table `order_items`
--
ALTER TABLE `order_items`
  ADD CONSTRAINT `order_items_ibfk_1` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `order_items_ibfk_2` FOREIGN KEY (`product_id`) REFERENCES `products` (`product_id`) ON DELETE RESTRICT;

--
-- Constraints for table `secure_downloads`
--
ALTER TABLE `secure_downloads`
  ADD CONSTRAINT `secure_downloads_ibfk_1` FOREIGN KEY (`order_item_id`) REFERENCES `order_items` (`order_item_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `secure_downloads_ibfk_2` FOREIGN KEY (`asset_id`) REFERENCES `digital_assets` (`asset_id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
