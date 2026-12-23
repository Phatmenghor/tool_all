"use client";

/**
 * Free API - the 19 beginner tutorials. Each one points at a real endpoint in the playground.
 */
import Link from "next/link";
import { Translate, panel } from "./ui";

/** [English title, Khmer title, playground operation id] */
const TUTORIALS: [string, string, string][] = [
  ["How to get products", "របៀបទាញយកផលិតផល", "get_api_v1_ecommerce_products_all"],
  ["How to get products with pagination", "ទាញយកផលិតផលជាទំព័រ", "get_api_v1_ecommerce_products"],
  ["How to get all products without pagination", "ទាញយកផលិតផលទាំងអស់", "get_api_v1_ecommerce_products_all"],
  ["How to search products", "ស្វែងរកផលិតផល", "get_api_v1_ecommerce_products"],
  ["How to create an API key", "បង្កើតសោ API", "post_api_v1_api_keys"],
  ["How to create a product", "បង្កើតផលិតផល", "post_api_v1_ecommerce_products"],
  ["How to update a product", "កែប្រែផលិតផល", "put_api_v1_ecommerce_products_id"],
  ["How to delete a product", "លុបផលិតផល", "delete_api_v1_ecommerce_products_id"],
  ["How to register an application user", "ចុះឈ្មោះអ្នកប្រើ", "post_api_v1_auth_register"],
  ["How to log in", "ចូលគណនី", "post_api_v1_auth_login"],
  ["How to create roles", "បង្កើតតួនាទី", "post_api_v1_roles"],
  ["How to assign roles", "កំណត់តួនាទី", "patch_api_v1_users_id"],
  ["How to upload images", "ផ្ទុកឡើងរូបភាព", "post_api_v1_files_upload"],
  ["How to create a shopping cart", "បង្កើតកន្ត្រកទិញ", "post_api_v1_ecommerce_carts"],
  ["How to create an order", "បង្កើតការបញ្ជាទិញ", "post_api_v1_ecommerce_orders"],
  ["How to create a movie", "បង្កើតភាពយន្ត", "post_api_v1_movie_movies"],
  ["How to add movies to a watchlist", "បន្ថែមភាពយន្តទៅបញ្ជីមើល", "post_api_v1_movie_watchlists"],
  ["How to extend data retention", "បន្ថែមរយៈពេលរក្សាទិន្នន័យ", "post_api_v1_api_keys_id_extend"],
  ["How to reset sample data", "កំណត់ទិន្នន័យគំរូឡើងវិញ", "post_api_v1_sandbox_reset"],
];

export default function Tutorials({ t }: { t: Translate }) {
  return (
    <section className={panel}>
      <h2 className="text-xl font-semibold">{t("Tutorials", "មេរៀន")}</h2>
      <ol className="list-decimal space-y-1 pl-5">
        {TUTORIALS.map(([en, km, op], i) => (
          <li key={i}>
            <Link className="underline" href={`/free-api/playground?op=${op}`}>
              {t(en, km)}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
