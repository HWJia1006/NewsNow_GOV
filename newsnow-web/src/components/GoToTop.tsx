export function GoToTop() {
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    })
  }

  return (
    <button
      type='button'
      title='回到顶部'
      className='i-ph:arrow-fat-up-duotone btn text-xl'
      onClick={scrollToTop}
    />
  )
}
