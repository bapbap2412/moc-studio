import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { getStoreCatalog } from '@/lib/store-products'
import { sectionLinkClass } from '@/components/home/section-link'

export async function CategoryGrid() {
  const { categories } = await getStoreCatalog()
  return (
    <section aria-labelledby="categories-heading" className="mx-auto max-w-7xl px-4 pt-20 md:px-8">
      <div className="flex items-end justify-between gap-4">
        <h2 id="categories-heading" className="font-serif text-3xl md:text-4xl">
          Mua theo danh mục
        </h2>
        <Link href="/san-pham" className={sectionLinkClass}>
          Xem tất cả
          <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
        </Link>
      </div>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map((cat) => (
          <li key={cat.id}>
            <Link href={`/san-pham?category=${cat.slug}`} className="group relative block aspect-[4/5] overflow-hidden rounded-2xl md:rounded-3xl">
              <Image
                src={cat.imageUrl}
                alt=""
                fill
                unoptimized={/^https?:\/\//i.test(cat.imageUrl)}
                sizes="(min-width: 640px) 33vw, 100vw"
                className="object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#171613]/85 via-[#171613]/15 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-primary-foreground">
                <h3 className="font-serif text-3xl">{cat.name}</h3>
                <p className="mt-1 text-sm text-primary-foreground/80">{cat.description}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
