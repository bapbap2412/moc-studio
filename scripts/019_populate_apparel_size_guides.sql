-- Run once after migration 018. Fill empty per-product size guides from the
-- measurement charts supplied for clothing. Existing manually entered guides
-- are preserved. Each row is linked to the product's actual size IDs.
SET SESSION group_concat_max_len = 65535;

UPDATE products p
JOIN (
  SELECT
    chart_rows.product_id,
    CONCAT('[', GROUP_CONCAT(
      JSON_OBJECT(
        'sizeId', chart_rows.size_id,
        'heightMin', chart_rows.height_min,
        'heightMax', chart_rows.height_max,
        'weightMin', chart_rows.weight_min,
        'weightMax', chart_rows.weight_max,
        'bustMin', NULL,
        'bustMax', IF(chart_rows.measurement_type = 'bust', chart_rows.circumference_max, NULL),
        'waistMin', NULL,
        'waistMax', IF(chart_rows.measurement_type = 'waist', chart_rows.circumference_max, NULL),
        'hipMin', NULL,
        'hipMax', NULL
      )
      ORDER BY chart_rows.sort_order
      SEPARATOR ','
    ), ']') AS size_guide
  FROM (
    SELECT DISTINCT
      p2.id AS product_id,
      s.id AS size_id,
      s.sort_order,
      CASE UPPER(s.name)
        WHEN 'S' THEN IF(p2.gender = 'women', 148, 160)
        WHEN 'M' THEN IF(p2.gender = 'women', 153, 164)
        WHEN 'L' THEN IF(p2.gender = 'women', 153, 170)
        WHEN 'XL' THEN IF(p2.gender = 'women', 155, 174)
        WHEN 'XXL' THEN IF(p2.gender = 'women', 155, 165)
      END AS height_min,
      CASE UPPER(s.name)
        WHEN 'S' THEN IF(p2.gender = 'women', 153, 165)
        WHEN 'M' THEN IF(p2.gender = 'women', 155, 169)
        WHEN 'L' THEN IF(p2.gender = 'women', 158, 174)
        WHEN 'XL' THEN IF(p2.gender = 'women', 162, 176)
        WHEN 'XXL' THEN IF(p2.gender = 'women', 166, 177)
      END AS height_max,
      CASE UPPER(s.name)
        WHEN 'S' THEN IF(p2.gender = 'women', 38, 55)
        WHEN 'M' THEN IF(p2.gender = 'women', 43, 60)
        WHEN 'L' THEN IF(p2.gender = 'women', 46, 66)
        WHEN 'XL' THEN IF(p2.gender = 'women', 53, 70)
        WHEN 'XXL' THEN IF(p2.gender = 'women', 57, 76)
      END AS weight_min,
      CASE UPPER(s.name)
        WHEN 'S' THEN IF(p2.gender = 'women', 43, 60)
        WHEN 'M' THEN IF(p2.gender = 'women', 46, 65)
        WHEN 'L' THEN IF(p2.gender = 'women', 53, 70)
        WHEN 'XL' THEN IF(p2.gender = 'women', 57, 76)
        WHEN 'XXL' THEN IF(p2.gender = 'women', 66, 80)
      END AS weight_max,
      IF(p2.product_type IN ('pants', 'skirt'), 'waist', 'bust') AS measurement_type,
      CASE UPPER(s.name)
        WHEN 'S' THEN IF(p2.product_type IN ('pants', 'skirt'), 78, 96)
        WHEN 'M' THEN IF(p2.product_type IN ('pants', 'skirt'), 85, 100)
        WHEN 'L' THEN IF(p2.product_type IN ('pants', 'skirt'), 90, 104)
        WHEN 'XL' THEN IF(p2.product_type IN ('pants', 'skirt'), 98, 108)
        WHEN 'XXL' THEN IF(p2.product_type IN ('pants', 'skirt'), 105, 112)
      END AS circumference_max
    FROM products p2
    JOIN categories c ON c.id = p2.category_id
    JOIN product_variants pv ON pv.product_id = p2.id
    JOIN sizes s ON s.id = pv.size_id
    WHERE p2.product_type IN ('shirt', 'pants', 'dress', 'jacket', 'skirt')
      AND c.slug <> 'tre-em'
      AND UPPER(s.name) IN ('S', 'M', 'L', 'XL', 'XXL')
  ) AS chart_rows
  GROUP BY chart_rows.product_id
) AS guides ON guides.product_id = p.id
SET p.size_guide = guides.size_guide
WHERE p.size_guide IS NULL OR JSON_LENGTH(p.size_guide) = 0;
