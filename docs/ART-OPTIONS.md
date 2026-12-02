# Art sourcing options (design open question 15)

Justin asked for options on design choices. This one does not block the build: everything is built against procedural placeholder art (coloured extruded blocks and simple sprites) behind the atlas manifest from design section 17.5a, so any option below can be swapped in later.

Required style (decided): slightly stylised modern military, readable on a phone, original, never copied from the reference games. Needs: about 60 unit sprites, 40 to 60 structure sprites with upgrade levels, UI icons, map symbols for the army echelons.

| Option | What it is | Look | Cost and effort | Licence risk | Consistency |
|---|---|---|---|---|---|
| A. CC0 low-poly packs (for example Kenney, Quaternius), rendered to sprites with a scripted Blender step | Take free 3D models, render at the fixed isometric camera into atlases | Clean, stylised, a little generic | Free; moderate work for me; gaps for military variety | Low: CC0, checked per asset | Good, because one render step unifies it |
| B. Procedural and scripted models | Build structures and vehicles from parametric shapes in code or Blender scripts | Distinct, simple, very consistent | Free; the most work for me; limited detail | None | Excellent; can reach a clear style identity |
| C. Commissioned artist | A person draws or models the set against the manifest | Best ceiling, unique | Money and time on your side; a brief and revisions | None if the contract is clear | Excellent with one artist |
| D. AI-assisted concept plus manual cleanup | Generate concepts, then rebuild as models | Fast exploration | Free to cheap; a lot of cleanup | Unclear for generated images; avoid as final art | Poor unless rebuilt |

**Recommendation:** start with B plus A for the first playable (clear, readable, no licence worries), render everything through one pipeline so the style is consistent, and keep the manifest so Option C can replace pieces later (capital and hero structures first) if you want a distinctive look. Do not use D for shipped art.

**Decision needed from you, not urgent:** which of A and B you want as the base look, and whether a commissioned set is something you want to budget for before beta.


**Decided (Justin, 2026-12-02):** base look is the low-poly 3D render (style options mockups in the project files, `design/art-options/`, option B), built from procedural models through one render pipeline (options A and B of the table above). A commissioned set remains optional later for hero pieces. See DESIGN-V2 decision 46.
