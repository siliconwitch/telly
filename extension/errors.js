const tellyErrors = (() => {
  const errors = new Map();
  let showChange = () => {};

  const read = () => [...errors].map(([source, error]) => ({ source, ...error }));

  const add = (source, message) => {
    errors.set(source, { message, time: new Date() });
    showChange();
  };

  const clear = (source) => {
    errors.delete(source);
    showChange();
  };

  const onChange = (newShowChange) => {
    showChange = newShowChange;
  };

  return { read, add, clear, onChange };
})();
