-- MySQL dump style
CREATE TABLE `authors` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(200) NOT NULL COMMENT 'Pen name',
  `kind` enum('person','collective') NOT NULL DEFAULT 'person',
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `authors_name_uq` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Who wrote it';

CREATE TABLE `books` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `author_id` int unsigned DEFAULT NULL,
  `isbn` char(13) CHARACTER SET ascii NOT NULL,
  `title` varchar(500) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `books_author_idx` (`author_id`),
  UNIQUE KEY `books_isbn_title` (`isbn`, `title`),
  CONSTRAINT `books_author_fk` FOREIGN KEY (`author_id`) REFERENCES `authors` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB;
