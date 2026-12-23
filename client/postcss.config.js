// Scope Tailwind's reset and utilities to the hero so Bootstrap pages stay independent.
module.exports = {
  plugins: [
    require('tailwindcss'),
    {
      postcssPlugin: 'scope-hero',
      OnceExit(root) {
        root.walkRules(rule => {
          if (rule.parent.type === 'atrule' && rule.parent.name === 'keyframes') return;
          rule.selectors = rule.selectors.map(sel =>
            ['html', 'body', ':host', ':root'].includes(sel) ? '.campus-hero' : ':where(.campus-hero) ' + sel
          );
        });
      },
    },
  ],
};
