-- Validate the relational references before replacing the compatibility keys.
ALTER TABLE tavernaculo.inventory
  ADD CONSTRAINT inventory_relational_product_fk
  FOREIGN KEY (product_id) REFERENCES tavernaculo_next.products(id);

ALTER TABLE tavernaculo.stock_reservations
  ADD CONSTRAINT stock_reservations_relational_order_fk
  FOREIGN KEY (order_id) REFERENCES tavernaculo_next.orders(id),
  DROP CONSTRAINT stock_reservations_order_id_fkey;

ALTER TABLE tavernaculo.stock_movements
  ADD CONSTRAINT stock_movements_relational_order_fk
  FOREIGN KEY (order_id) REFERENCES tavernaculo_next.orders(id),
  DROP CONSTRAINT stock_movements_order_id_fkey;

ALTER TABLE tavernaculo.receipts
  ADD CONSTRAINT receipts_relational_order_fk
  FOREIGN KEY (order_id) REFERENCES tavernaculo_next.orders(id),
  DROP CONSTRAINT receipts_order_id_fkey;
