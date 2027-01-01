/** Photographs used by the landing scenes. The masks in public/scenes cut them into layers. */
export const photo = (id, width = 1600) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}&q=80`;

export const PHOTOS = {
  peak: '1454496522488-7a8e488e8606',
  dusk: '1483728642387-6c3bdd6c93e5',
  backwater: '1506461883276-594a12b11cf3',
  houseboat: '1593693397690-362cb9666fc2',
  windPalace: '1477587458883-47145ed94245',
  beachHuts: '1587922546307-776227941871',
  hillTown: '1622308644420-b20142dc993c',
};

/** Uncropped, so a mask drawn on the full frame lines up. */
export const plate = (id, width = 2000) =>
  `https://images.unsplash.com/photo-${id}?auto=format&w=${width}&q=80`;

export const masked = (id, mask, width) => ({
  backgroundImage: `url("${plate(id, width)}")`,
  WebkitMaskImage: `url("/scenes/${mask}.webp")`,
  maskImage: `url("/scenes/${mask}.webp")`,
});
