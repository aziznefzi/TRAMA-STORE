export default function TableHead({ cols }) {
  return (
    <thead className="bg-canvas text-muted">
      <tr>
        {cols.map((col) => (
          <th key={col} scope="col" className="px-5 py-3 font-medium">
            {col}
          </th>
        ))}
      </tr>
    </thead>
  )
}
