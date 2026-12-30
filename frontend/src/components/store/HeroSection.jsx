import { useStore } from '../../context/StoreContext'
import AppIcon from '../common/AppIcon'
import ProductImage from '../common/ProductImage'

export default function HeroSection() {
  const { browse } = useStore()

  return (
    <section
      aria-label="The art of less collection"
      className="relative isolate flex min-h-[515px] items-center overflow-hidden bg-[#40362c] text-[#f8f5ef] lg:min-h-[clamp(510px,39vw,710px)]"
    >
      <ProductImage
        id="campaign"
        alt="Model in an espresso wool coat in a sunlit concrete passage"
        className="absolute inset-0 -z-20 h-full w-full object-cover object-[62%_20%] lg:object-[center_17%]"
      />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#1b1713b8_0%,#211b16a0_32%,#1a151235_68%,transparent_100%)] sm:bg-[linear-gradient(90deg,#1b17138c_0%,#221c165c_35%,transparent_68%)]" />

      <div className="mx-auto w-full max-w-[1800px] px-7 pt-1 sm:px-14 lg:px-[7.1%]">
        <p className="flex items-center gap-3 text-xs font-medium tracking-[.25em] uppercase">
          <span className="h-px w-7 bg-[#d6c7b4]" /> Chapter 01 / The Atelier Edit
        </p>
        <h1 className="mt-5 max-w-xl font-serif text-[clamp(4.4rem,7.6vw,8.6rem)] leading-[.78] font-medium tracking-[-.045em]">
          The Art
          <br />
          of <em className="font-normal">Less.</em>
        </h1>
        <p className="mt-7 max-w-[290px] text-sm leading-[1.8] text-[#f0e9df] sm:max-w-sm sm:text-[15px]">
          Considered silhouettes. Honest materials.
          <br />A wardrobe that speaks softly.
        </p>
        <button
          type="button"
          onClick={() => browse('Collections')}
          className="mt-7 inline-flex min-h-12 items-center gap-7 bg-[#f8f7f4] px-5 text-sm font-medium text-[#141414] transition hover:bg-[#e7ddcf]"
        >
          Explore the Collection <AppIcon name="arrow" size={17} />
        </button>
      </div>

      <div className="absolute right-7 bottom-6 hidden items-center gap-3 text-xs tracking-[.2em] uppercase sm:flex lg:right-12">
        <span className="h-px w-8 bg-[#f5ecdf]" /> 01 / The Atelier Edit
      </div>
    </section>
  )
}
