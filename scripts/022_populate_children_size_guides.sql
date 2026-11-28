-- Run once after migration 021. Populate empty children's apparel guides only.
-- These are generic estimated height/weight ranges keyed by size labels, not
-- manufacturer measurements. Confirm each product against supplier data and
-- correct the guide in Admin / Products before relying on recommendations.
-- Circumference fields remain empty unless entered in the product editor.
SET SESSION group_concat_max_len = 65535;

UPDATE products p
JOIN categories c ON c.id = p.category_id AND c.slug = 'tre-em'
JOIN (
  SELECT g.product_id, CONCAT('[', GROUP_CONCAT(
    JSON_OBJECT(
      'sizeId', g.size_id,
      'heightMin', g.height_min,
      'heightMax', g.height_max,
      'weightMin', g.weight_min,
      'weightMax', g.weight_max,
      'bustMin', NULL,
      'bustMax', NULL,
      'waistMin', NULL,
      'waistMax', NULL,
      'hipMin', NULL,
      'hipMax', NULL
    ) ORDER BY g.sort_order SEPARATOR ','
  ), ']') AS size_guide
  FROM (
    SELECT DISTINCT p2.id AS product_id, s.id AS size_id, s.sort_order,
      CASE UPPER(TRIM(s.name))
        WHEN 'XS' THEN 85 WHEN 'S' THEN 95 WHEN 'M' THEN 105 WHEN 'L' THEN 115 WHEN 'XL' THEN 125
        WHEN '2T' THEN 80 WHEN '3T' THEN 85 WHEN '4T' THEN 95 WHEN '5T' THEN 100 WHEN '6T' THEN 105
        WHEN '7T' THEN 110 WHEN '8T' THEN 115 WHEN '10T' THEN 125 WHEN '12T' THEN 135 WHEN '14T' THEN 145
        ELSE CAST(s.name AS UNSIGNED) - 5
      END AS height_min,
      CASE UPPER(TRIM(s.name))
        WHEN 'XS' THEN 105 WHEN 'S' THEN 115 WHEN 'M' THEN 125 WHEN 'L' THEN 135 WHEN 'XL' THEN 145
        WHEN '2T' THEN 90 WHEN '3T' THEN 95 WHEN '4T' THEN 105 WHEN '5T' THEN 110 WHEN '6T' THEN 115
        WHEN '7T' THEN 120 WHEN '8T' THEN 125 WHEN '10T' THEN 135 WHEN '12T' THEN 145 WHEN '14T' THEN 155
        ELSE CAST(s.name AS UNSIGNED) + 5
      END AS height_max,
      CASE UPPER(TRIM(s.name))
        WHEN 'XS' THEN 10 WHEN 'S' THEN 13 WHEN 'M' THEN 16 WHEN 'L' THEN 20 WHEN 'XL' THEN 24
        WHEN '2T' THEN 10 WHEN '3T' THEN 11 WHEN '4T' THEN 13 WHEN '5T' THEN 15 WHEN '6T' THEN 16
        WHEN '7T' THEN 18 WHEN '8T' THEN 20 WHEN '10T' THEN 24 WHEN '12T' THEN 29 WHEN '14T' THEN 35
        ELSE CASE CAST(s.name AS UNSIGNED)
          WHEN 70 THEN 7 WHEN 80 THEN 9 WHEN 90 THEN 11 WHEN 100 THEN 13 WHEN 110 THEN 16
          WHEN 120 THEN 20 WHEN 130 THEN 24 WHEN 140 THEN 29 WHEN 150 THEN 35 WHEN 160 THEN 42
          ELSE NULL
        END
      END AS weight_min,
      CASE UPPER(TRIM(s.name))
        WHEN 'XS' THEN 13 WHEN 'S' THEN 16 WHEN 'M' THEN 20 WHEN 'L' THEN 24 WHEN 'XL' THEN 29
        WHEN '2T' THEN 12 WHEN '3T' THEN 14 WHEN '4T' THEN 16 WHEN '5T' THEN 18 WHEN '6T' THEN 20
        WHEN '7T' THEN 23 WHEN '8T' THEN 25 WHEN '10T' THEN 29 WHEN '12T' THEN 35 WHEN '14T' THEN 42
        ELSE CASE CAST(s.name AS UNSIGNED)
          WHEN 70 THEN 9 WHEN 80 THEN 11 WHEN 90 THEN 13 WHEN 100 THEN 16 WHEN 110 THEN 20
          WHEN 120 THEN 24 WHEN 130 THEN 29 WHEN 140 THEN 35 WHEN 150 THEN 42 WHEN 160 THEN 50
          ELSE NULL
        END
      END AS weight_max
    FROM products p2
    JOIN categories c2 ON c2.id = p2.category_id AND c2.slug = 'tre-em'
    JOIN product_variants pv ON pv.product_id = p2.id
    JOIN sizes s ON s.id = pv.size_id
    WHERE p2.product_type IN ('shirt', 'pants', 'dress', 'jacket', 'skirt')
      AND (
        UPPER(TRIM(s.name)) IN ('XS','S','M','L','XL','2T','3T','4T','5T','6T','7T','8T','10T','12T','14T')
        OR (TRIM(s.name) REGEXP '^[0-9]{2,3}$' AND CAST(s.name AS UNSIGNED) BETWEEN 70 AND 160)
      )
  ) g
  WHERE g.weight_min IS NOT NULL AND g.weight_max IS NOT NULL
  GROUP BY g.product_id
) guides ON guides.product_id = p.id
SET p.size_guide = guides.size_guide
WHERE p.size_guide IS NULL OR JSON_LENGTH(p.size_guide) = 0;
