UPDATE products SET data=json_patch(data,'{"photos":["/media/valirian-rotulo-juramento"],"artwork":true,"style":"Pale Ale","description":"A Pale Ale da Valirian que abre a jornada do aventureiro. Uma cerveja de perfil lupulado e amargor presente, com o malte dando sustentação ao conjunto.","profile":"Lupulada","sensory":["Malte","Lúpulo","Amargor presente"],"specs":[]}') WHERE id='juramento';
--> statement-breakpoint
UPDATE products SET data=json_patch(data,'{"photos":["/media/valirian-rotulo-druida"],"artwork":true,"name":"Sangue de Druida"}') WHERE id='druida';
--> statement-breakpoint
UPDATE products SET data=json_patch(data,'{"photos":["/media/valirian-rotulo-elixir"],"artwork":true}') WHERE id='elixir';
--> statement-breakpoint
UPDATE products SET data=json_patch(data,'{"photos":["/media/valirian-rotulo-orvalho"],"artwork":true,"name":"Orvalho de Valirian"}') WHERE id='orvalho';
--> statement-breakpoint
UPDATE products SET data=json_patch(data,'{"photos":["/media/valirian-rotulo-tempestade"],"artwork":true}') WHERE id='tempestade';
--> statement-breakpoint
UPDATE products SET data=json_patch(data,'{"photos":["/media/valirian-rotulo-nefertari"],"artwork":true}') WHERE id='nefertari';
